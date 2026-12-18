const cds = require('@sap/cds');
const { getApplicationRoles } = require('../../utils/commons/jwt-claims');

module.exports = cds.service.impl(async function () {

    const  erp = cds.connect.to('ZDEALER_PORTAL_SRV');

    this.on("READ", "Plants", async (req) => {
        let query = req.query;

        if (getApplicationRoles(req.user).includes("Dealer")) {
            const where = req.query.SELECT.where;
            query = {
                ...req.query,
                SELECT: {
                    ...req.query.SELECT,
                    where: where?.length
                        ? [
                            { xpr: where },
                            "and",
                            { ref: ["Persona"] },
                            "=",
                            { val: "Dealer" },
                        ]
                        : [
                            { ref: ["Persona"] },
                            "=",
                            { val: "Dealer" },
                        ],
                },
            };
        }

        return (await erp).run(query);
    });

    this.on(
        "READ",
        [
            "Customers",
            "Materials",
            "Converting_Partners",
            "Business_AreaSet",
            "Sales_DocumentSet",
            "User_DetailsSet",
            "ConsigneeSet",
            "Sal_Ord_ItemSet",
            "Sal_Ord_HeaderSet",
            "SO_ItemSet",
            "SO_HeaderSet",
            "Delivery_AddSet",
            "Simulate_ord_headSet",
            "Bapi_retSet",
            "Simulate_ord_condition_exSet",
            "OrderItemdataSet",
            "OrderPatnerSet",
            "Claim_ScreenSet",
            "Sim_cond_dataSet",
            "Comp_statusSet"
        ],
        async (req) => {
            return (await erp).run(req.query);
        },
    );

})
