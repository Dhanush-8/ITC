const cds = require("@sap/cds");
const businessAreas = require("./common/business-areas");
const payments = require("./payments/payments-handler");
const invoices = require("./invoices/invoices-handler");
const claims = require("./claims/claims-handler");

module.exports = class FinanceService extends cds.ApplicationService {
  async init() {
    businessAreas.register(this, this.entities.BusinessAreas);
    payments.register(this);
    invoices.register(this);
    claims.register(this);

    return super.init();
  }
};
