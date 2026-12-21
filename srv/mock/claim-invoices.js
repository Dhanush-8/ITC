const rows = [
  { businessArea: "Bhadrachalam", invoicingLocation: "ITC Limited-PSPD-BCM", docNo: "900113445", deliveryNo: "80174127", itemNo: "000010", complaintRefNo: "", docDate: "2025-02-19", paymentStatus: "Open", consignee: "42", product: "RSAFG0300", staxType: "IGST", claimStatus: "Doc. Rtn Sales", relaunch: false, recentRejected: false, gstInvoiceNo: "1111224", invAmount: "47369.00", invQty: "0.500", claimHistory: "0.000", claimQty: "0.500", claimBasis: "LumpSum", crmRefNo: "" },
  { businessArea: "Bhadrachalam", invoicingLocation: "ITC Limited-PSPD-BCM", docNo: "900113446", deliveryNo: "80174128", itemNo: "000010", complaintRefNo: "", docDate: "2025-02-19", paymentStatus: "Open", consignee: "42", product: "RSAFG0300", staxType: "IGST", claimStatus: "Claim Launched", relaunch: false, recentRejected: false, gstInvoiceNo: "1111225", invAmount: "46953.00", invQty: "0.500", claimHistory: "0.100", claimQty: "0.400", claimBasis: "LumpSum", crmRefNo: "" },
  { businessArea: "Bhadrachalam", invoicingLocation: "ITC Limited-PSPD-BCM", docNo: "900113461", deliveryNo: "80174155", itemNo: "000010", complaintRefNo: "", docDate: "2025-04-24", paymentStatus: "Open", consignee: "42", product: "SARTM0210", staxType: "IGST", claimStatus: "", relaunch: false, recentRejected: false, gstInvoiceNo: "1111226", invAmount: "88420.00", invQty: "0.200", claimHistory: "0.000", claimQty: "0.200", claimBasis: "LumpSum", crmRefNo: "" },
  { businessArea: "Bhadrachalam", invoicingLocation: "ITC Limited-PSPD-BCM", docNo: "900113486", deliveryNo: "80174190", itemNo: "000010", complaintRefNo: "", docDate: "2025-09-18", paymentStatus: "Open", consignee: "42", product: "SARTM0210", staxType: "IGST", claimStatus: "", relaunch: false, recentRejected: true, gstInvoiceNo: "1111227", invAmount: "122291.00", invQty: "0.100", claimHistory: "0.000", claimQty: "0.100", claimBasis: "LumpSum", crmRefNo: "" },
];

const contains = (value, text) =>
  !text || String(value).toLowerCase().includes(String(text).toLowerCase());

const search = (c = {}) => {
  const invoices = c.invoiceNumbers || [];
  const gstInvoices = c.gstInvoiceNumbers || [];
  const byNumber = (r) =>
    (!invoices.length && !gstInvoices.length) ||
    invoices.includes(r.docNo) ||
    gstInvoices.includes(r.gstInvoiceNo);
  return rows.filter(
    (r) =>
      byNumber(r) &&
      (!c.docDateFrom || r.docDate >= c.docDateFrom) &&
      (!c.docDateTo || r.docDate <= c.docDateTo) &&
      contains(r.consignee, c.consignee) &&
      contains(r.invoicingLocation, c.invoicingLocation) &&
      contains(r.product, c.product) &&
      (!c.inProcessClaims || !!r.claimStatus),
  );
};

module.exports = { search };
