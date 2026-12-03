const cds = require("@sap/cds");

async function fetchSalesOrders(orderNumbers) {

    const erp = await cds.connect.to("ERP_SALES");

    /*
     * Implement this after checking ERP $metadata.
     *
     * Required information:
     * 1. Sales order entity set
     * 2. Sales order number property
     * 3. Item navigation property/entity
     * 4. Item number property
     * 5. Customer property
     *
     * The exact query depends on the ERP OData service.
     */

    throw new Error(
        "ERP Sales Order OData mapping is not configured"
    );
}

module.exports = {
    fetchSalesOrders
};