
"use strict";

const cds = require("@sap/cds");
const erp = require("../../lib/erp-context");
const STRINGS = require("../../utils/constants/authentication-strings");

module.exports = cds.service.impl(function () {

  /**
   * Normalizes an ERP code to a consistent uppercase format.
   *
   * @param {unknown} value - ERP code received from the request.
   * @returns {string|null} Normalized ERP code or null if invalid.
   */
  function normalizeErpCode(value) {
    if (typeof value !== "string" || !value.trim()) {
      return null;
    }

    return value.trim().toUpperCase();
  }

  /**
   * Builds the authentication context for the current user.
   *
   * @param {object} req - CAP request context.
   * @param {string|null} chosenCode - Explicitly selected ERP code.
   * @returns {object} Authentication context matching MeResult.
   */
  function buildMe(req, chosenCode = null) {

    // Resolve ERP systems accessible to the current user.
    const allowedErps = erp.getAllowedErps(req.user);

    // Prefer explicit ERP selection over the request header.
    const requestedErp = normalizeErpCode(
      chosenCode ?? req.headers?.[STRINGS.HEADERS.ERP]
    );

    // Select an ERP only when the user is authorized to access it.
    const selectedErp = erp.pickErp(
      allowedErps,
      requestedErp
    );

    // List all configured ERP systems and indicate user-level access.
    const erpOptions = erp.configuredErps().map((system) => ({
      code: system.code,
      label: system.label,
      enabled: allowedErps.some(
        (allowed) => allowed.code === system.code
      ),
    }));

    return {
      userId: req.user.id,
      roles: Object.keys(req.user.roles || {}),
      modules: erp.modulesFor(req.user),
      erpOptions,
      selectedErp: selectedErp?.code ?? null,

      // Persistence of the last selected ERP is not implemented yet.
      lastErp: null,

      needsSelection: selectedErp === null,
    };
  }

  /**
   * Returns the current user's authentication context.
   *
   * Called by the frontend after successful authentication.
   *
   * @param {object} req - CAP request context.
   * @returns {object} Current user context.
   */
  this.on(STRINGS.EVENTS.ME, (req) => {
    return buildMe(req);
  });

  /**
   * Validates and processes the ERP selected by the user.
   *
   * The selected ERP must be present in the user's authorized ERP list.
   * Selection is currently not persisted.
   *
   * @param {object} req - CAP request context.
   * @returns {object} Updated authentication context.
   */
  this.on(STRINGS.EVENTS.SELECT_ERP, (req) => {

    // Validate the ERP parameter.
    const requestedCode = req.data?.erp;

    if (typeof requestedCode !== "string" || !requestedCode.trim()) {
      return req.reject(400, STRINGS.ERRORS.ERP_REQUIRED);
    }

    // Normalize the ERP code.
    const selectedCode = normalizeErpCode(requestedCode);

    // Resolve ERP systems accessible to the current user.
    const allowedErps = erp.getAllowedErps(req.user);

    // Verify that the requested ERP is authorized.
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

    // Log successful ERP selection.
    cds.log(STRINGS.LOG_CATEGORY).info(
      STRINGS.LOG_MESSAGES.ERP_SELECTION_SUCCESS,
      {
        user: req.user.id,
        erp: selectedCode,
      }
    );

    // Return the updated authentication context.
    return buildMe(req, selectedCode);
  });

});
