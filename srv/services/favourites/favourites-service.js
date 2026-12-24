"use strict";

const cds = require("@sap/cds");
const STRINGS = require("../../utils/constants/favourites-strings");
const PORTAL_STRINGS = require("../../utils/constants/zdealer-portal-strings");

module.exports = cds.service.impl(function () {
    async function getCurrentUserId(req) {
        if (!req.user?.id) {
            req.reject(401, STRINGS.ERRORS.AUTHENTICATED_USER_REQUIRED);
        }

        const portalService = await cds.connect.to("zdealerportalService");
        const customer = await portalService.send(
            PORTAL_STRINGS.EVENTS.GET_LOGGED_IN_USER_CUSTOMER_ID,
            {},
        );
        const userId = String(customer?.customerId ?? "").trim();
        if (!userId) {
            req.reject(404, STRINGS.ERRORS.CUSTOMER_ID_NOT_RESOLVED);
        }

        return userId;
    }

    function rejectMismatchedUserId(req, userId) {
        if (
            req.data?.userId != null &&
            String(req.data.userId).trim() !== userId
        ) {
            req.reject(403, STRINGS.ERRORS.USER_ID_MISMATCH);
        }
    }

    function addUserIdFilter(query, userId) {
        const ownerFilter = [
            { ref: ["userId"] },
            "=",
            { val: userId },
        ];
        query.where = query.where?.length
            ? [{ xpr: query.where }, "and", ...ownerFilter]
            : ownerFilter;
    }

    this.before("READ", "Favourites", async (req) => {
        const userId = await getCurrentUserId(req);
        addUserIdFilter(req.query.SELECT, userId);
    });

    this.before("CREATE", "Favourites", async (req) => {
        const userId = await getCurrentUserId(req);
        rejectMismatchedUserId(req, userId);
        req.data.userId = userId;
    });

    this.before("UPDATE", "Favourites", async (req) => {
        const userId = await getCurrentUserId(req);
        rejectMismatchedUserId(req, userId);
        req.data.userId = userId;
        addUserIdFilter(req.query.UPDATE, userId);
    });

    this.before("DELETE", "Favourites", async (req) => {
        const userId = await getCurrentUserId(req);
        addUserIdFilter(req.query.DELETE, userId);
    });
});
