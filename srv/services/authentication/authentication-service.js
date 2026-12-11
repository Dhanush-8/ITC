
"use strict";

const cds = require("@sap/cds");
const erp = require("../../lib/erp-context");
const STRINGS = require("../../utils/constants/authentication-strings");

const {
  getApplicationRoles
} = require("../../utils/commons/authorization");

const {
  getLogger
} = require("../../lib/logging/logger");

const authLogger = getLogger(
  STRINGS.LOG_MODULES.AUTHENTICATION
);

const authzLogger = getLogger(
  STRINGS.LOG_MODULES.AUTHORIZATION
);

module.exports = cds.service.impl(function () {

  /**
   * Normalizes an ERP code.
   *
   * @param {string|null|undefined} value
   * @returns {string|null}
   */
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

    const userId = req.user.id;

    const allowedErps = erp.getAllowedErps(req.user);

    const requestedErp = normalizeErpCode(
      chosenCode ?? req.headers?.[STRINGS.HEADERS.ERP]
    );

    const selectedErp = erp.pickErp(
      allowedErps,
      requestedErp
    );

    const applicationRoles = getApplicationRoles(req.user);

    const scopes = erp.scopesFor(req.user);

    const userContext = {
      userId,
      roles: applicationRoles,
      scopes,
      erpOptions: allowedErps.map((system) => ({
        code: system.code,
        label: system.label,
        service: system.service,
        enabled: true
      })),
      selectedErp: selectedErp?.code ?? null,
      lastErp: null,
      needsSelection: selectedErp === null
    };

    authLogger.debug(
      STRINGS.LOG_MESSAGES.USER_CONTEXT_RESOLVED,
      {
        event: STRINGS.LOG_EVENTS.USER_CONTEXT_RESOLVED,
        outcome: STRINGS.LOG_OUTCOMES.SUCCESS,
        userId,
        roleCount: applicationRoles.length,
        allowedErpCount: allowedErps.length,
        selectedErp: userContext.selectedErp,
        needsSelection: userContext.needsSelection
      }
    );

    return userContext;
  }

  /**
   * Retrieves the current user's portal context.
   */
  this.on(STRINGS.EVENTS.GET_USER_CONTEXT, (req) => {

    const userId = req.user.id;

    authLogger.debug(
      STRINGS.LOG_MESSAGES.USER_CONTEXT_REQUESTED,
      {
        event: STRINGS.LOG_EVENTS.USER_CONTEXT_REQUEST,
        userId
      }
    );

    authLogger.debug(
      STRINGS.LOG_MESSAGES.AUTHENTICATED_USER_ACCEPTED,
      {
        event: STRINGS.LOG_EVENTS.AUTHENTICATION_SUCCESS,
        outcome: STRINGS.LOG_OUTCOMES.SUCCESS,
        userId
      }
    );

    return buildUserContext(req);
  });

  /**
   * Updates the ERP preference for the current user.
   */
  this.on(STRINGS.EVENTS.UPDATE_ERP_PREFERENCE, (req) => {

    const userId = req.user.id;

    const requestedCode = req.data?.erp;

    // Validate ERP input.
    if (
      typeof requestedCode !== "string" ||
      !requestedCode.trim()
    ) {

      authzLogger.warn(
        STRINGS.LOG_MESSAGES.ERP_SELECTION_REJECTED,
        {
          event: STRINGS.LOG_EVENTS.ERP_SELECTION_REJECTED,
          outcome: STRINGS.LOG_OUTCOMES.DENIED,
          reason: STRINGS.LOG_REASONS.ERP_REQUIRED,
          userId
        }
      );

      return req.reject(
        400,
        STRINGS.ERRORS.ERP_REQUIRED
      );
    }

    const selectedCode = normalizeErpCode(requestedCode);

    // Resolve ERP systems permitted for the current user.
    const allowedErps = erp.getAllowedErps(req.user);

    const isAuthorized = allowedErps.some(
      (system) => system.code === selectedCode
    );

    // Reject unauthorized ERP selection.
    if (!isAuthorized) {

      authzLogger.warn(
        STRINGS.LOG_MESSAGES.ERP_AUTHORIZATION_DENIED,
        {
          event: STRINGS.LOG_EVENTS.ERP_AUTHORIZATION_DENIED,
          outcome: STRINGS.LOG_OUTCOMES.DENIED,
          reason: STRINGS.LOG_REASONS.ERP_NOT_ALLOWED,
          userId,
          requestedErp: selectedCode
        }
      );

      return req.reject(
        403,
        STRINGS.ERRORS.ERP_NOT_ALLOWED
      );
    }

    // ERP authorization successful.
    authzLogger.info(
      STRINGS.LOG_MESSAGES.ERP_AUTHORIZATION_GRANTED,
      {
        event: STRINGS.LOG_EVENTS.ERP_AUTHORIZATION_GRANTED,
        outcome: STRINGS.LOG_OUTCOMES.SUCCESS,
        userId,
        selectedErp: selectedCode
      }
    );

    authLogger.info(
      STRINGS.LOG_MESSAGES.ERP_SELECTION_SUCCESS,
      {
        event: STRINGS.EVENTS.UPDATE_ERP_PREFERENCE,
        userId,
        selectedErp: selectedCode
      }
    );

    return buildUserContext(req, selectedCode);
  });

});
