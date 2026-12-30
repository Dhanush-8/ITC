const rows = [
  { businessArea: "2000", sapDocType: "DC", docType: "Credit Note", docNo: "0900113446", invoiceNo: "0900113446", docDate: "2026-11-02", dueDate: "2026-12-02", paymentTerm: "C030", docAmount: "46953.00", balanceAmount: "46953.00", referenceNo: "E36A125101000096", claimAmount: "0.00" },
  { businessArea: "2000", sapDocType: "RV", docType: "Invoice", docNo: "0900113433", invoiceNo: "0900113433", docDate: "2026-09-24", dueDate: "2026-10-24", paymentTerm: "C030", docAmount: "566400.00", balanceAmount: "566400.00", referenceNo: "E24AC22161000009", claimAmount: "0.00" },
  { businessArea: "2000", sapDocType: "RV", docType: "Invoice", docNo: "0900113501", invoiceNo: "0900113501", docDate: "2026-11-10", dueDate: "2027-01-09", paymentTerm: "C060", docAmount: "312500.00", balanceAmount: "212500.00", referenceNo: "E24AC22161000041", claimAmount: "1500.00" },
  { businessArea: "3000", sapDocType: "DG", docType: "Debit Note", docNo: "0900113522", invoiceNo: "0900113522", docDate: "2026-10-05", dueDate: "2026-11-04", paymentTerm: "C030", docAmount: "18250.00", balanceAmount: "18250.00", referenceNo: "E36A125101000120", claimAmount: "0.00" },
  { businessArea: "2000", sapDocType: "RV", docType: "Invoice", docNo: "0900114010", invoiceNo: "0900114010", docDate: "2026-11-20", dueDate: "2026-12-20", paymentTerm: "C030", docAmount: "780000.00", balanceAmount: "780000.00", referenceNo: "E24AC22161000077", claimAmount: "0.00" },
  { businessArea: "2000", sapDocType: "RV", docType: "Invoice", docNo: "0900113990", invoiceNo: "0900113990", docDate: "2026-08-14", dueDate: "2026-09-13", paymentTerm: "C030", docAmount: "245000.00", balanceAmount: "95000.00", referenceNo: "E24AC22161000063", claimAmount: "2500.00" },
];

const DAY = 24 * 60 * 60 * 1000;

const overdueDaysOf = (dueDate, today) =>
  Math.max(0, Math.floor((today - new Date(dueDate)) / DAY));

const inRange = (value, from, to) =>
  (!from || value >= from) && (!to || value <= to);

const search = (f = {}, today = new Date()) => {
  const docTypes = (f.docTypes || []).map((t) => t.toLowerCase());
  return rows
    .map((r) => {
      const overdueDays = overdueDaysOf(r.dueDate, today);
      return { ...r, tds: "0.00", tdsBase: "0.00", tdsAmount: "0.00", balancePayable: r.balanceAmount, customer: f.customer, overdueDays, overdue: overdueDays > 0 };
    })
    .filter(
      (r) =>
        inRange(r.docDate, f.docDateFrom, f.docDateTo) &&
        inRange(r.dueDate, f.dueDateFrom, f.dueDateTo) &&
        (!f.docNo || r.docNo.includes(f.docNo)) &&
        (!f.referenceNo || r.referenceNo.includes(f.referenceNo)) &&
        (f.overdueDays == null || r.overdueDays > f.overdueDays) &&
        (!docTypes.length || docTypes.includes(r.docType.toLowerCase())),
    );
};

module.exports = { search };
