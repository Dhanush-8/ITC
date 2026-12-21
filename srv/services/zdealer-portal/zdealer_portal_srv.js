const cds = require('@sap/cds');
const {
    getApplicationRoles,
    getJwtClaims,
} = require('../../utils/commons/jwt-claims');
const { SELECT } = require("@sap/cds/lib/ql/cds-ql");

module.exports = cds.service.impl(async function () {

    const  erp = cds.connect.to('ZDEALER_PORTAL_SRV');

    this.on("getLoggedInUserCustomerId", async (req) => {
        const email = String(getJwtClaims(req.user).email ?? "").trim();
        if (!email) {
            return req.reject(401, "Authenticated token does not contain an email");
        }

        const atIndex = email.indexOf("@");
        const emailUsername =
            atIndex > 0 ? email.slice(0, atIndex).toUpperCase() : "";
        if (!emailUsername) {
            return req.reject(400, "Authenticated token email is invalid");
        }
        if (emailUsername.length > 19) {
            return req.reject(400, "Authenticated token email username is too long");
        }

        const erpService = await erp;
        const { User_DetailsSet } = erpService.entities;
        const userDetails = await erpService.run(
            SELECT.from(User_DetailsSet).where({
                Email_serach: emailUsername,
            }),
        );

        const customerIds = [
            ...new Set(
                userDetails
                    .map(({ User }) =>
                        String(User ?? "")
                            .trim()
                            .replace(/^C1300/i, ""),
                    )
                    .filter(Boolean),
            ),
        ];

        if (customerIds.length === 0) {
            return req.reject(404, "Customer ID was not found for the logged-in user");
        }
        if (customerIds.length > 1) {
            return req.reject(409, "Multiple customer IDs were found for the logged-in user");
        }

        return { customerId: customerIds[0] };
    });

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
