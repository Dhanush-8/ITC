const cds = require('@sap/cds');

module.exports = cds.service.impl(async function () {

    const  customer = cds.connect.to('customer');

    this.on("READ", "Customers", async (req) => {
        return (await customer).run(req.query);
    });

      this.on("READ", "Plants", async (req) => {
        return (await customer).run(req.query);
    })
});