
"use strict";

const cds = require("@sap/cds");
const STRINGS = require("../utils/constants/authentication-strings");
const {
  getScopes
} = require("../utils/commons/jwt-claims");


const fail = (code, message) =>
  Object.assign(new Error(message), { code });

// --------------------------------------------------
// Question 1: Which ERPs can this user access?
// --------------------------------------------------

function configuredErps() {
  return cds.env.erp?.systems || [];
}

function getAllowedErps(user) {
  const allErps = configuredErps();
  const erpAccess = user?.attr?.erpAccess;

  if (!erpAccess) {
    return allErps;
  }

  const allowedCodes = []
    .concat(erpAccess)
    .flatMap((value) => String(value).split(","))
    .map((code) => code.trim().toUpperCase())
    .filter(Boolean);

  return allErps.filter((erp) =>
    allowedCodes.includes(String(erp.code).toUpperCase())
  );
}

// --------------------------------------------------
// Question 2: Which ERP is selected?
// --------------------------------------------------

function pickErp(allowedErps, chosenCode) {
  if (allowedErps.length === 1) {
    return allowedErps[0];
  }

  if (!chosenCode) {
    return null;
  }

  const normalizedCode = String(chosenCode)
    .trim()
    .toUpperCase();

  return (
    allowedErps.find(
      (erp) => String(erp.code).toUpperCase() === normalizedCode
    ) || null
  );
}

// --------------------------------------------------
// Resolve ERP for actual business service requests
// --------------------------------------------------

async function resolveErp(req) {
  const allowedErps = getAllowedErps(req.user);

  if (allowedErps.length === 0) {
    throw fail(403, STRINGS.ERRORS.NO_ERP_AVAILABLE);
  }

  const chosenCode = req.headers[STRINGS.HEADERS.ERP];

  if (allowedErps.length > 1 && !chosenCode) {
    throw fail(428, STRINGS.ERRORS.ERP_SELECTION_REQUIRED);
  }

  const erp = pickErp(allowedErps, chosenCode);

  if (!erp) {
    throw fail(403, STRINGS.ERRORS.ERP_NOT_ALLOWED);
  }

  return erp;
}

// --------------------------------------------------
// Question 3: Which scopes does the CAP user have?
// --------------------------------------------------

function scopesFor(user) {
  return getScopes(user);
}

// --------------------------------------------------
// Exports
// --------------------------------------------------

module.exports = {
  configuredErps,
  getAllowedErps,
  pickErp,
  resolveErp,
  scopesFor,
  scopesFor,
  getAllowedErps,
  pickErp
};
