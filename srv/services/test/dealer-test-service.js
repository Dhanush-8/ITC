"use strict";

const cds = require("@sap/cds");
const erpContext = require("../../lib/erp-context");
const STRINGS = require("../../utils/constants/authentication-strings");

module.exports = cds.service.impl(function () {

  this.on("dealerTest", async (req) => {

    const user = req.user;

    if (!user.is("Dealer")) {
      return req.reject(403, STRINGS.ERRORS.DEALER_ROLE_REQUIRED);
    }

    const allowedErps = erpContext.getAllowedErps(user);

    if (allowedErps.length === 0) {
      return req.reject(403, STRINGS.ERRORS.NO_ERP_AVAILABLE);
    }

    const chosenCode = req.headers[STRINGS.HEADERS.ERP];

    const selectedErp = erpContext.pickErp(
      allowedErps,
      chosenCode
    );

    const scopes = erpContext.scopesFor(user);

    return {
      userId: user.id,
      role: "Dealer",
      allowedErps: allowedErps.map((erp) => erp.code),
      selectedErp: selectedErp?.code || null,
      scopes
    };
  });

});