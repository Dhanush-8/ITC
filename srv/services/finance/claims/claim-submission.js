"use strict";

const cds = require("@sap/cds");
const claimInvoicesErp = require("./claim-invoices-erp");
const claimSubmitErp = require("./claim-submit-erp");
const claimDocuments = require("./claim-documents");
const { assertClaimsOpen } = require("./claim-lock");
const { fail, reject } = require("../common/errors");
const { restrictReads, restrictInput, restrictDocuments } = require("../common/customer-access");
const {
    EVENTS,
    ENTITIES,
    CLAIM_DEFAULTS,
    CLAIM_REQUIRED_FIELDS,
    CLAIM_SEARCH_REQUIRED_FIELDS,
    CLAIM_ERRORS,
    LOG_CATEGORY,
} = require("../../../utils/constants/finance-strings");

const { SELECT, INSERT, UPDATE } = cds.ql;
const log = cds.log(LOG_CATEGORY);

const amountOf = (v) => (v === undefined || v === null || v === "" ? 0 : Number(v));

const round2 = (n) => Math.round(n * 100) / 100;

const blank = (v) => !String(v ?? "").trim();

const checkRequired = (req, data, prefix, fields = CLAIM_REQUIRED_FIELDS) => {
    for (const [field, label] of Object.entries(fields)) {
        if (blank(data[field])) fail(req, CLAIM_ERRORS.FIELD_REQUIRED(label), `${prefix}/${field}`);
    }
};

const checkClaimType = async (req, claimType, subClaimType, target) => {
    if (blank(claimType) || blank(subClaimType)) return;
    const sub = await SELECT.one.from(ENTITIES.SUB_CLAIM_TYPES)
        .where({ claimType_code: claimType, code: subClaimType, active: true });
    if (!sub) fail(req, CLAIM_ERRORS.INVALID_SUB_CLAIM_TYPE(subClaimType, claimType), target);
};

const validateSearch = async (req, c) => {
    checkRequired(req, c, "criteria", CLAIM_SEARCH_REQUIRED_FIELDS);
    if (c.docDateFrom && c.docDateTo && c.docDateFrom > c.docDateTo) {
        fail(req, CLAIM_ERRORS.INVALID_DATE_RANGE, "criteria/docDateFrom");
    }
    await checkClaimType(req, c.claimType, c.subClaimType, "criteria/subClaimType");
};

const validateItems = (req, items) => {
    const seen = new Set();
    items.forEach((item, i) => {
        const line = i + 1;
        const target = (f) => `claim/items/${i}/${f}`;
        if (blank(item.invoiceNo)) fail(req, CLAIM_ERRORS.ITEM_INVOICE_NO_REQUIRED(line), target("invoiceNo"));
        if (blank(item.itemNo)) fail(req, CLAIM_ERRORS.ITEM_NO_REQUIRED(line), target("itemNo"));
        if (!(amountOf(item.claimValue) > 0)) {
            fail(req, CLAIM_ERRORS.ITEM_CLAIM_VALUE_INVALID(line), target("claimValue"));
        }
        for (const f of ["amount", "otherCharges", "claimQty"]) {
            if (amountOf(item[f]) < 0) fail(req, CLAIM_ERRORS.ITEM_NEGATIVE_VALUE(line, f), target(f));
        }
        const key = `${item.invoiceNo}/${item.itemNo}`;
        if (seen.has(key)) {
            fail(req, CLAIM_ERRORS.ITEM_DUPLICATE(item.invoiceNo, item.itemNo), target("invoiceNo"));
        }
        seen.add(key);
    });
};

const validateClaim = async (req, c) => {
    checkRequired(req, c, "claim");
    await checkClaimType(req, c.claimType, c.subClaimType, "claim/subClaimType");

    for (const field of ["debitNoteAmount", "debitNoteAmountGst"]) {
        if (amountOf(c[field]) < 0) fail(req, CLAIM_ERRORS.NEGATIVE_AMOUNT(field), `claim/${field}`);
    }

    const items = c.items || [];
    if (!items.length) return fail(req, CLAIM_ERRORS.ITEMS_REQUIRED, "claim/items");
    validateItems(req, items);
};

const toClaimItem = (item) => ({
    businessArea: item.businessArea,
    invoicingLocation: item.invoicingLocation,
    invoiceNo: item.invoiceNo,
    gstInvoiceNo: item.gstInvoiceNo,
    deliveryNo: item.deliveryNo,
    itemNo: item.itemNo,
    invoiceDate: item.invoiceDate,
    invoiceAmount: item.invoiceAmount,
    invoiceQty: item.invoiceQty,
    claimHistory: item.claimHistory,
    product: item.product,
    claimQty: item.claimQty,
    claimBasis: item.claimBasis,
    amount: item.amount,
    consignee: item.consignee,
    crmRefNo: item.crmRefNo,
    cenvat: !!item.cenvat,
    otherCharges: amountOf(item.otherCharges),
    claimValue: item.claimValue,
});

const register = (srv) => {
    restrictReads(srv, {
        Claims: ["customer"],
        ClaimItems: ["claim", "customer"],
        ClaimDocuments: ["claim", "customer"],
    });
    restrictInput(srv, {
        [EVENTS.SEARCH_CLAIM_INVOICES]: "criteria",
        [EVENTS.SUBMIT_CLAIM]: "claim",
    });
    restrictDocuments(srv, {
        documents: ENTITIES.CLAIM_DOCUMENTS_PROJECTION,
        parent: "claim",
        parentEntity: ENTITIES.CLAIMS,
        customerField: "customer",
        notFound: CLAIM_ERRORS.CLAIM_NOT_FOUND,
    });

    srv.on(EVENTS.SEARCH_CLAIM_INVOICES, async (req) => {
        const c = req.data.criteria || {};
        await validateSearch(req, c);
        if (req.errors) return;
        try {
            return await claimInvoicesErp.search(c);
        } catch (error) {
            log.error(CLAIM_ERRORS.ERP_SEARCH_FAILED.message, { error: error?.message, reason: error?.reason?.message });
            return fail(req, CLAIM_ERRORS.ERP_SEARCH_FAILED);
        }
    });

    srv.on(EVENTS.SUBMIT_CLAIM, async (req) => {
        await assertClaimsOpen(req);
        const c = req.data.claim || {};
        await validateClaim(req, c);
        const documents = claimDocuments.parseDocuments(req, c.documents || []);
        if (req.errors) return;

        const db = await cds.connect.to("db");
        const ID = cds.utils.uuid();
        const totalAmount = round2(c.items.reduce((sum, item) => sum + amountOf(item.claimValue), 0));
        const status = CLAIM_DEFAULTS.STATUS;

        await db.run(
            INSERT.into(ENTITIES.CLAIMS).entries({
                ID,
                customer: c.customer,
                claimType_code: c.claimType,
                subClaimType: c.subClaimType,
                businessArea: c.businessArea,
                submittedOn: new Date().toISOString().slice(0, 10),
                totalAmount,
                status,
                debitNoteNo: c.debitNoteNo,
                debitNoteDate: c.debitNoteDate,
                debitNoteAmount: c.debitNoteAmount,
                debitNoteAmountGst: c.debitNoteAmountGst,
                remarks: c.remarks,
                items: c.items.map(toClaimItem),
                documents,
            })
        );

        let erpClaim;
        try {
            erpClaim = await claimSubmitErp.submit(c);
        } catch (error) {
            const reason = claimSubmitErp.rejectionMessage(error);
            log.error(CLAIM_ERRORS.ERP_SUBMIT_FAILED.message, {
                error: error?.message,
                status: error?.reason?.status,
                reason: reason ?? error?.reason?.message,
            });
            return reject(req, reason ? CLAIM_ERRORS.ERP_SUBMIT_REJECTED(reason) : CLAIM_ERRORS.ERP_SUBMIT_FAILED);
        }

        const { claimNo, claimYear } = erpClaim;
        if (claimNo) {
            await db.run(UPDATE.entity(ENTITIES.CLAIMS).set({ claimNo }).where({ ID }));
        } else {
            log.warn(CLAIM_ERRORS.ERP_CLAIM_NUMBER_MISSING, { ID });
        }

        const uploaded = await claimDocuments.uploadSubmitted(db, documents);

        return { ID, claimNo, claimYear, status, totalAmount, documents: uploaded };
    });

    srv.before("CREATE", ENTITIES.CLAIM_DOCUMENTS_PROJECTION, async (req) => {
        const claimID = req.data.claim_ID;
        if (!claimID) return fail(req, CLAIM_ERRORS.CLAIM_ID_REQUIRED, "claim_ID");

        const claim = await SELECT.one.from(ENTITIES.CLAIMS).columns("ID").where({ ID: claimID });
        if (!claim) return fail(req, CLAIM_ERRORS.CLAIM_NOT_FOUND(claimID), "claim_ID");

        const { count } = await SELECT.one.from(ENTITIES.CLAIM_DOCUMENTS)
            .columns("count(*) as count").where({ claim_ID: claimID });
        if (count >= CLAIM_DEFAULTS.MAX_DOCUMENTS) {
            fail(req, CLAIM_ERRORS.MAX_DOCUMENTS_EXCEEDED(CLAIM_DEFAULTS.MAX_DOCUMENTS));
        }
    });
};

module.exports = { register };
