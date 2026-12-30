"use strict";

const cds = require("@sap/cds");
const { SERVICES, ERP_CLAIM_SUBMIT } = require("../../../utils/constants/finance-strings");

const text = (value) => String(value ?? "").trim();

const decimal = (scale) => (value) => Number(value).toFixed(scale);

const amount = decimal(2);

const quantity = decimal(6);

const itemNumber = (value) => text(value).padStart(6, "0");

const toErpDate = (value) => `/Date(${Date.parse(`${text(value).slice(0, 10)}T00:00:00Z`)})/`;

const compact = (fields) =>
    Object.fromEntries(
        Object.entries(fields)
            .filter(([, [value]]) => text(value) !== "")
            .map(([name, [value, format = text]]) => [name, format(value)])
    );

const toErpItem = (claim, item) => compact({
    Customer: [claim.customer],
    Name1: [item.customerName],
    ShName: [item.shipToName],
    Salesorg: [item.salesOrg],
    BusArea: [item.businessArea || claim.businessArea],
    Bupla: [item.businessPlace],
    SalesOff: [item.salesOffice],
    Plant: [item.plant],
    DocType: [item.billingType],
    InvType: [item.invoiceType],
    DocNumber: [item.invoiceNo],
    ItmNumber: [item.itemNo, itemNumber],
    DocDate: [item.invoiceDate, toErpDate],
    ShipTo: [item.consignee],
    InvQty: [item.invoiceQty, quantity],
    SalesUnit: [item.salesUnit],
    AtctlUnit: [item.actualUnit],
    InvAmnt: [item.invoiceAmount, amount],
    NetValue: [item.netValue, amount],
    StaxType: [item.staxType],
    Material: [item.product],
    ClaimQty: [item.claimQty, quantity],
    ClaimVal: [item.claimValue, amount],
});

const buildPayload = (claim) => ({
    Customer: text(claim.customer),
    claimType: text(claim.claimType),
    SubClaimType: text(claim.subClaimType),
    [ERP_CLAIM_SUBMIT.ITEMS]: claim.items.map((item) => toErpItem(claim, item)),
});

const toResult = (response) => {
    const header = response?.d ?? response ?? {};
    const nested = header[ERP_CLAIM_SUBMIT.ITEMS];
    const items = Array.isArray(nested) ? nested : nested?.results ?? [];
    const source = [header, ...items].find((row) => text(row.ClaimNumber).replace(/^0+/, ""));
    return {
        claimNo: source ? text(source.ClaimNumber) : null,
        claimYear: source ? text(source.ClaimYear) || null : null,
    };
};

const submit = async (claim) => {
    const erp = await cds.connect.to(SERVICES.ERP);
    const response = await erp.send({
        method: "POST",
        path: ERP_CLAIM_SUBMIT.PATH,
        data: buildPayload(claim),
        headers: { accept: "application/json", "content-type": "application/json" },
    });
    return toResult(response);
};

const rejectionMessage = (error) => {
    const response = error?.reason?.response;
    if (response?.status !== 400) return null;
    const message = response.body?.error?.message;
    return text(message?.value ?? message) || null;
};

module.exports = { submit, buildPayload, rejectionMessage };
