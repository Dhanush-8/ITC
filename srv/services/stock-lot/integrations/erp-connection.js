"use strict";

const cds = require("@sap/cds");
const STRING = require("../../../utils/constants/stocklot-strings");
const { getErp } = require("../../../utils/commons/erp-context");

function getSelectedErp(req) {
  return String(req?.erp ?? getErp(req) ?? "")
    .trim()
    .toUpperCase();
}

async function connectToErp(req) {
  if (getSelectedErp(req) === "PSPD") {
    return cds.connect.to("ZDEALER_PORTAL_SRV");
  } else if (getSelectedErp(req) === "CPP") {
    return cds.connect.to("ZDEALER_PORTAL_SRV");
  }

  const error = new Error(STRING.ERRORS.S4_ERP_NOT_IMPLEMENTED);
  error.statusCode = 501;
  throw error;
}

module.exports = {
  connectToErp,
  getSelectedErp,
};
