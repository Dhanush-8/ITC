const cds = require('@sap/cds');

module.exports = cds.service.impl(async function () {

    const  erp = cds.connect.to('ZDEALER_PORTAL_SRV');

    this.on(
        "READ",
        [
            "Customers",
            "Plants",
            "Materials",
            "Converting_Partners",
            "Business_AreaSet",
            "Sales_DocumentSet",
            "User_DetailsSet",
        ],
        async (req) => {
            return (await erp).run(req.query);
        },
    );

})
