const cds = require('@sap/cds');
const {
    getApplicationRoles,
    getJwtClaims,
} = require('../../utils/commons/jwt-claims');
const { SELECT } = require("@sap/cds/lib/ql/cds-ql");
const STRING = require("../../utils/constants/zdealer-portal-strings");
const { getLogger } = require("../../lib/logging/logger");

module.exports = cds.service.impl(async function () {

    const  erp = cds.connect.to('ZDEALER_PORTAL_SRV');
    const portalLogger = getLogger(STRING.LOG_MODULES.ZDEALER_PORTAL);

    function rejectCustomerLookup(req, status, message, reason) {
        portalLogger.warn(STRING.LOG_MESSAGES.REQUEST_REJECTED, {
            event: STRING.LOG_EVENTS.REQUEST_REJECTED,
            operation: req.event || null,
            outcome: STRING.LOG_OUTCOMES.DENIED,
            reason,
            status,
            userId: req.user?.id || null,
        });

        return req.reject(status, message);
    }

    this.on(STRING.EVENTS.GET_LOGGED_IN_USER_CUSTOMER_ID, async (req) => {
        const email = String(getJwtClaims(req.user).email ?? "").trim();
        if (!email) {
            return rejectCustomerLookup(
                req,
                401,
                STRING.ERRORS.TOKEN_EMAIL_REQUIRED,
                STRING.LOG_REASONS.TOKEN_EMAIL_REQUIRED,
            );
        }

        const atIndex = email.indexOf("@");
        const emailUsername =
            atIndex > 0 ? email.slice(0, atIndex).toUpperCase() : "";
        if (!emailUsername) {
            return rejectCustomerLookup(
                req,
                400,
                STRING.ERRORS.TOKEN_EMAIL_INVALID,
                STRING.LOG_REASONS.TOKEN_EMAIL_INVALID,
            );
        }
        if (emailUsername.length > 19) {
            return rejectCustomerLookup(
                req,
                400,
                STRING.ERRORS.TOKEN_EMAIL_USERNAME_TOO_LONG,
                STRING.LOG_REASONS.TOKEN_EMAIL_USERNAME_TOO_LONG,
            );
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
            return rejectCustomerLookup(
                req,
                404,
                STRING.ERRORS.CUSTOMER_ID_NOT_FOUND,
                STRING.LOG_REASONS.CUSTOMER_ID_NOT_FOUND,
            );
        }
        if (customerIds.length > 1) {
            return rejectCustomerLookup(
                req,
                409,
                STRING.ERRORS.MULTIPLE_CUSTOMER_IDS_FOUND,
                STRING.LOG_REASONS.MULTIPLE_CUSTOMER_IDS_FOUND,
            );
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
            "Comp_statusSet",
            "Material_sheet_invSet"
        ],
        async (req) => {
            return (await erp).run(req.query);
        },
    );

})
