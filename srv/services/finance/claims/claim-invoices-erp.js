"use strict";

const cds = require("@sap/cds");
const { SERVICES, ERP_CLAIM_SCREEN } = require("../../../utils/constants/finance-strings");

const toErpDate = (value) => String(value).slice(0, 10).replace(/-/g, "");

const quote = (value) => `'${String(value).replace(/'/g, "''")}'`;

const fromErpDate = (value) => {
    if (!value) return null;
    const plain = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
    if (plain) return `${plain[1]}-${plain[2]}-${plain[3]}`;
    const ms = /\/Date\((-?\d+)/.exec(value);
    const date = ms ? new Date(Number(ms[1])) : new Date(value);
    return isNaN(date) ? null : date.toISOString().slice(0, 10);
};

const buildFilter = (criteria) =>
    Object.entries(ERP_CLAIM_SCREEN.FILTERS)
        .filter(([field]) => !(String(criteria[field] ?? "").trim() === ""))
        .map(([field, erpField]) => {
            const raw = String(criteria[field]).trim();
            const value = ERP_CLAIM_SCREEN.DATE_FIELDS.includes(field) ? toErpDate(raw) : raw;
            return `${erpField} eq ${quote(value)}`;
        })
        .join(" and ");

const toInvoiceRow = (r) => ({
    businessArea: r.BusiArea,
    invoicingLocation: r.InvoiceLoc,
    docNo: r.DocNo,
    deliveryNo: r.Do,
    itemNo: r.Item,
    complaintRefNo: null,
    docDate: fromErpDate(r.DocDate),
    paymentStatus: null,
    consignee: r.Consignee,
    product: r.Product,
    staxType: r.STaxType,
    claimStatus: null,
    relaunch: false,
    recentRejected: false,
    gstInvoiceNo: r.InvoiceNo,
    invAmount: null,
    invQty: null,
    claimHistory: null,
    claimQty: null,
    claimBasis: null,
    crmRefNo: null,
});

const contains = (value, text) =>
    !String(text ?? "").trim() || String(value ?? "").toLowerCase().includes(String(text).trim().toLowerCase());

const matchesLocalFilters = (criteria) => {
    const invoices = criteria.invoiceNumbers || [];
    const gstInvoices = criteria.gstInvoiceNumbers || [];
    return (row) =>
        ((!invoices.length && !gstInvoices.length) ||
            invoices.includes(row.docNo) ||
            gstInvoices.includes(row.gstInvoiceNo)) &&
        contains(row.consignee, criteria.consignee) &&
        contains(row.product, criteria.product);
};

const search = async (criteria) => {
    const erp = await cds.connect.to(SERVICES.ERP);
    const filter = encodeURIComponent(buildFilter(criteria));
    const result = await erp.send({
        method: "GET",
        path: `${ERP_CLAIM_SCREEN.PATH}?$filter=${filter}&$format=json`,
    });
    const rows = Array.isArray(result) ? result : result?.results || result?.d?.results || [];
    return rows.map(toInvoiceRow).filter(matchesLocalFilters(criteria));
};

module.exports = { search, buildFilter, toInvoiceRow };
