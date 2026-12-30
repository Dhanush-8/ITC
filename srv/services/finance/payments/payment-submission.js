"use strict";

const cds = require("@sap/cds");
const openItems = require("../../../mock/open-items");
const { fail } = require("../common/errors");
const { restrictReads, restrictInput, restrictDocuments } = require("../common/customer-access");
const {
    EVENTS,
    ENTITIES,
    PAYMENT_DEFAULTS,
    PAYMENT_REQUIRED_FIELDS,
    PAYMENT_SEARCH_REQUIRED_FIELDS,
    PAYMENT_ERRORS,
} = require("../../../utils/constants/finance-strings");

const { SELECT, INSERT } = cds.ql;

const amountOf = (v) => (v === undefined || v === null || v === "" ? 0 : Number(v));

const round2 = (n) => Math.round(n * 100) / 100;

const blank = (v) => !String(v ?? "").trim();

const nextRefNo = async (db) => {
    const prefix = `${PAYMENT_DEFAULTS.NUMBER_PREFIX}-${new Date().getFullYear()}-`;
    const rows = await db.run(
        SELECT.from(ENTITIES.PAYMENTS).columns("paymentReferenceNo")
            .where("paymentReferenceNo like", `${prefix}%`)
    );
    const last = rows.reduce((max, r) => Math.max(max, Number(r.paymentReferenceNo.slice(prefix.length)) || 0), 0);
    return prefix + String(last + 1).padStart(PAYMENT_DEFAULTS.NUMBER_LENGTH, "0");
};

const checkRequired = (req, data, prefix, fields) => {
    for (const [field, label] of Object.entries(fields)) {
        if (blank(data[field])) fail(req, PAYMENT_ERRORS.FIELD_REQUIRED(label), `${prefix}/${field}`);
    }
};

const isOverdue = (item, paymentDate) =>
    !!(item.overdue || (item.dueDate && paymentDate && item.dueDate < paymentDate));

const validateItems = (req, items) => {
    const seen = new Set();
    items.forEach((item, i) => {
        const line = i + 1;
        const target = (f) => `payment/items/${i}/${f}`;
        if (blank(item.docNo)) fail(req, PAYMENT_ERRORS.ITEM_DOC_NO_REQUIRED(line), target("docNo"));
        if (!(amountOf(item.balanceAmount) > 0)) {
            fail(req, PAYMENT_ERRORS.ITEM_BALANCE_INVALID(line), target("balanceAmount"));
        }
        if (!blank(item.docAmount) && amountOf(item.balanceAmount) > amountOf(item.docAmount)) {
            fail(req, PAYMENT_ERRORS.ITEM_BALANCE_EXCEEDS_DOC(line), target("balanceAmount"));
        }
        for (const field of ["tds", "tdsBase", "tdsAmount"]) {
            if (amountOf(item[field]) < 0) fail(req, PAYMENT_ERRORS.ITEM_NEGATIVE_VALUE(line, field), target(field));
        }
        if (amountOf(item.tdsAmount) > amountOf(item.balanceAmount)) {
            fail(req, PAYMENT_ERRORS.ITEM_TDS_EXCEEDS_BALANCE(line), target("tdsAmount"));
        }
        if (seen.has(item.docNo)) fail(req, PAYMENT_ERRORS.ITEM_DUPLICATE(item.docNo), target("docNo"));
        seen.add(item.docNo);
    });
};

const validatePayment = async (req, p) => {
    checkRequired(req, p, "payment", PAYMENT_REQUIRED_FIELDS);

    if (!blank(p.paymentType)) {
        const type = await SELECT.one.from(ENTITIES.PAYMENT_TYPES).where({ code: p.paymentType, active: true });
        if (!type) fail(req, PAYMENT_ERRORS.INVALID_PAYMENT_TYPE(p.paymentType), "payment/paymentType");
    }

    if (!blank(p.instrumentType) && !PAYMENT_DEFAULTS.INSTRUMENT_TYPES.includes(p.instrumentType)) {
        fail(req, PAYMENT_ERRORS.INVALID_INSTRUMENT_TYPE(p.instrumentType), "payment/instrumentType");
    }

    if (!(amountOf(p.instrumentAmount) > 0)) {
        fail(req, PAYMENT_ERRORS.INSTRUMENT_AMOUNT_INVALID, "payment/instrumentAmount");
    }

    for (const field of ["tds194Q", "tds194A"]) {
        if (amountOf(p[field]) < 0) fail(req, PAYMENT_ERRORS.NEGATIVE_AMOUNT(field), `payment/${field}`);
    }

    const items = p.items || [];
    if (!items.length) return fail(req, PAYMENT_ERRORS.ITEMS_REQUIRED, "payment/items");
    validateItems(req, items);

    if (items.some((item) => isOverdue(item, p.paymentDate)) && blank(p.lateReason)) {
        fail(req, PAYMENT_ERRORS.LATE_REASON_REQUIRED, "payment/lateReason");
    }
};

const toPaymentItem = (item, paymentDate) => ({
    businessArea: item.businessArea,
    sapDocType: item.sapDocType,
    docType: item.docType,
    docNo: item.docNo,
    invoiceNo: item.invoiceNo,
    docDate: item.docDate,
    dueDate: item.dueDate,
    paymentTerm: item.paymentTerm,
    docAmount: item.docAmount,
    balanceAmount: item.balanceAmount,
    referenceNo: item.referenceNo,
    claimAmount: amountOf(item.claimAmount),
    tds: amountOf(item.tds),
    tdsBase: amountOf(item.tdsBase),
    tdsAmount: amountOf(item.tdsAmount),
    balancePayable: round2(amountOf(item.balanceAmount) - amountOf(item.tdsAmount)),
    overdue: isOverdue(item, paymentDate),
    remarks: item.remarks,
});

const register = (srv) => {
    restrictReads(srv, {
        Payments: ["customer"],
        PaymentItems: ["payment", "customer"],
        PaymentDocuments: ["payment", "customer"],
    });
    restrictInput(srv, {
        [EVENTS.SEARCH_OPEN_ITEMS]: "criteria",
        [EVENTS.SUBMIT_PAYMENT]: "payment",
    });
    restrictDocuments(srv, {
        documents: ENTITIES.PAYMENT_DOCUMENTS_PROJECTION,
        parent: "payment",
        parentEntity: ENTITIES.PAYMENTS,
        customerField: "customerId",
        notFound: PAYMENT_ERRORS.PAYMENT_NOT_FOUND,
    });

    srv.on(EVENTS.SEARCH_OPEN_ITEMS, (req) => {
        const c = req.data.criteria || {};
        checkRequired(req, c, "criteria", PAYMENT_SEARCH_REQUIRED_FIELDS);
        if (req.errors) return;
        return openItems.search(c);
    });

    srv.on(EVENTS.SUBMIT_PAYMENT, async (req) => {
        const p = req.data.payment || {};
        await validatePayment(req, p);
        if (req.errors) return;

        const db = await cds.connect.to("db");
        const ID = cds.utils.uuid();
        const refNo = await nextRefNo(db);
        const amount = round2(p.items.reduce((sum, item) => sum + amountOf(item.balanceAmount), 0));

        await db.run(
            INSERT.into(ENTITIES.PAYMENTS).entries({
                ID,
                paymentReferenceNo: refNo,
                customerId: p.customer,
                paymentType_code: p.paymentType,
                instrumentType: p.instrumentType,
                instrumentUtrNo: p.instrumentNumber,
                instrumentAmount: p.instrumentAmount,
                draweeBank: p.draweeBank,
                depositingBank: p.depositingBank,
                tds194Q: amountOf(p.tds194Q),
                tds194A: amountOf(p.tds194A),
                paymentDate: p.paymentDate,
                submittedOn: new Date().toISOString().slice(0, 10),
                paymentAmount: amount,
                lateReason: p.lateReason,
                remarks: p.remarks,
                items: p.items.map((item) => toPaymentItem(item, p.paymentDate)),
            })
        );

        return { ID, refNo, amount };
    });

    srv.before("CREATE", ENTITIES.PAYMENT_DOCUMENTS_PROJECTION, async (req) => {
        const paymentID = req.data.payment_ID;
        if (!paymentID) return fail(req, PAYMENT_ERRORS.PAYMENT_ID_REQUIRED, "payment_ID");

        const payment = await SELECT.one.from(ENTITIES.PAYMENTS).columns("ID").where({ ID: paymentID });
        if (!payment) return fail(req, PAYMENT_ERRORS.PAYMENT_NOT_FOUND(paymentID), "payment_ID");

        const { count } = await SELECT.one.from(ENTITIES.PAYMENT_DOCUMENTS)
            .columns("count(*) as count").where({ payment_ID: paymentID });
        if (count >= PAYMENT_DEFAULTS.MAX_DOCUMENTS) {
            fail(req, PAYMENT_ERRORS.MAX_DOCUMENTS_EXCEEDED(PAYMENT_DEFAULTS.MAX_DOCUMENTS));
        }
    });
};

module.exports = { register, nextRefNo };
