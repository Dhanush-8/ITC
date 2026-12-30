"use strict";

const cds = require("@sap/cds");
const { reject } = require("../common/errors");
const { SERVICES, CLAIM_ERRORS } = require("../../../utils/constants/finance-strings");
const { EVENTS: PORTAL_LOCK_EVENTS } = require("../../../utils/constants/portal-locks-strings");

const assertClaimsOpen = async (req) => {
    const portalLock = await cds.connect.to(SERVICES.PORTAL_LOCK);
    const status = await portalLock.send(PORTAL_LOCK_EVENTS.GET_LOCKED_STATUS, {});
    if (!status?.isLocked) return;
    const until = new Date(status.endDateTime).toISOString();
    reject(req, CLAIM_ERRORS.CLAIMS_LOCKED(until));
};

module.exports = { assertClaimsOpen };
