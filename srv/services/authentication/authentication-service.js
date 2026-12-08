
"use strict";

const cds = require("@sap/cds");
const erp = require("../../lib/erp-context");
const STRINGS = require("../../utils/constants/authentication-strings");
const {
  getApplicationRoles
} = require("../../utils/commons/authorization");

module.exports = cds.service.impl(function () {

  function normalizeErpCode(value) {
    if (typeof value !== "string" || !value.trim()) {
      return null;
    }

    return value.trim().toUpperCase();
  }

  /**
   * Builds the current user's portal context.
   *
   * @param {object} req - CAP request context.
   * @param {string|null} chosenCode - Explicitly selected ERP code.
   * @returns {object} UserContext.
   */
  function buildUserContext(req, chosenCode = null) {

    const allowedErps = erp.getAllowedErps(req.user);

    const requestedErp = normalizeErpCode(
      chosenCode ?? req.headers?.[STRINGS.HEADERS.ERP]
    );

    const selectedErp = erp.pickErp(
      allowedErps,
      requestedErp
    );

    const erpOptions = erp.configuredErps().map((system) => ({
      code: system.code,
      label: system.label,
      enabled: allowedErps.some(
        (allowed) => allowed.code === system.code
      ),
    }));

    return {
      userId: req.user.id,
      roles: getApplicationRoles(req.user),
      scopes: erp.scopesFor(req.user),
      erpOptions: allowedErps.map(system => ({
        code: system.code,
        label: system.label,
        service: system.service,
        enabled: true
      })),
      selectedErp: selectedErp?.code ?? null,
      lastErp: null,
      needsSelection: selectedErp === null,
    };
  }

  /**
   * Retrieves the current user's portal context.
   */
  this.on(STRINGS.EVENTS.GET_USER_CONTEXT, (req) => {
    return buildUserContext(req);
  });

  /**
   * Updates the ERP preference for the current user.
   */
  this.on(STRINGS.EVENTS.UPDATE_ERP_PREFERENCE, (req) => {

    const requestedCode = req.data?.erp;

    if (typeof requestedCode !== "string" || !requestedCode.trim()) {
      return req.reject(400, STRINGS.ERRORS.ERP_REQUIRED);
    }

    const selectedCode = normalizeErpCode(requestedCode);

    const allowedErps = erp.getAllowedErps(req.user);

    const isAuthorized = allowedErps.some(
      (system) => system.code === selectedCode
    );

    if (!isAuthorized) {

      cds.log(STRINGS.LOG_CATEGORY).warn(
        STRINGS.LOG_MESSAGES.ERP_SELECTION_UNAUTHORIZED,
        {
          user: req.user.id,
          erp: selectedCode,
        }
      );

      return req.reject(
        403,
        STRINGS.ERRORS.ERP_NOT_ALLOWED
      );
    }

    cds.log(STRINGS.LOG_CATEGORY).info(
      STRINGS.LOG_MESSAGES.ERP_SELECTION_SUCCESS,
      {
        user: req.user.id,
        erp: selectedCode,
      }
    );

    return buildUserContext(req, selectedCode);
  });

});
