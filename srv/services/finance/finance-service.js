const cds = require("@sap/cds");
const payments = require("../../mock/payments");
const invoiceStatus = require("../../mock/invoice-status");
const claims = require("../../mock/claims");
const claimFlags = require("./claim-flags");
const businessAreas = require("./business-areas");

module.exports = class FinanceService extends cds.ApplicationService {
  async init() {
    const { Payments, PaymentTypes, ClaimFlags, BusinessAreas } = this.entities;
    const db = await cds.connect.to("db");

    const validate = async (req) => {
      const d = req.data;
      if (d.amount !== undefined && !(Number(d.amount) > 0)) {
        req.error(400, "Amount must be greater than 0", "amount");
      }
      if (d.paymentType_code !== undefined) {
        const type = await SELECT.one.from(PaymentTypes).where({ code: d.paymentType_code });
        if (!type) req.error(400, `Invalid payment type '${d.paymentType_code}'`, "paymentType_code");
      }
    };

    this.before("CREATE", Payments, async (req) => {
      await validate(req);
      if (req.errors) return;

      const d = req.data;
      const year = new Date().getFullYear();
      const prefix = `PAY-${year}-`;
      const last = await db.run(
        SELECT.one.from("itc.finance.Payments").columns("refNo")
          .where("refNo like", `${prefix}%`).orderBy("refNo desc")
      );
      const next = last ? Number(last.refNo.slice(prefix.length)) + 1 : 1;

      d.refNo = prefix + String(next).padStart(6, "0");
      d.submittedOn = new Date().toISOString().slice(0, 10);
      d.status = "Pending";
    });

    this.before("UPDATE", Payments, async (req) => {
      delete req.data.refNo;
      delete req.data.submittedOn;
      await validate(req);
    });

    this.after("READ", Payments, async (result) => {
      const rows = Array.isArray(result) ? result : result ? [result] : [];
      const ids = rows.map((r) => r.ID).filter(Boolean);
      if (!ids.length) return;
      const counts = await db.run(
        SELECT.from("itc.finance.PaymentDocuments")
          .columns("payment_ID", "count(*) as cnt")
          .where({ payment_ID: { in: ids } })
          .groupBy("payment_ID")
      );
      const byId = Object.fromEntries(counts.map((c) => [c.payment_ID, c.cnt]));
      for (const r of rows) r.documentCount = byId[r.ID] || 0;
    });

    this.on("getPayments", () => payments.list());

    this.on("getPayment", (req) => {
      const { ID } = req.data || {};
      if (!ID) return req.reject(400, "Payment ID is required");

      const payment = payments.find(ID);
      if (!payment) return req.reject(404, `Payment ${ID} not found`);

      return payment;
    });

    this.on("getInvoiceStatuses", () => invoiceStatus.list());

    this.on("getInvoiceStatus", (req) => {
      const { ID } = req.data || {};
      if (!ID) return req.reject(400, "Invoice ID is required");

      const invoice = invoiceStatus.find(ID);
      if (!invoice) return req.reject(404, `Invoice ${ID} not found`);

      return invoice;
    });

    claimFlags.register(this, ClaimFlags);
    businessAreas.register(this, BusinessAreas);

    this.on("getClaims", () => claims.list());

    this.on("getClaim", (req) => {
      const { ID } = req.data || {};
      if (!ID) return req.reject(400, "Claim ID is required");

      const claim = claims.find(ID);
      if (!claim) return req.reject(404, `Claim ${ID} not found`);

      return claim;
    });

    return super.init();
  }
};
