const invoiceStatus = require("../../../mock/invoice-status");

const register = (srv) => {
  srv.on("getInvoiceStatuses", () => invoiceStatus.list());

  srv.on("getInvoiceStatus", (req) => {
    const { ID } = req.data || {};
    if (!ID) return req.reject(400, "Invoice ID is required");

    const invoice = invoiceStatus.find(ID);
    if (!invoice) return req.reject(404, `Invoice ${ID} not found`);

    return invoice;
  });
};

module.exports = { register };
