
"use strict";

const cds = require("@sap/cds");

const erp = require("../../lib/erp-context");

const STRINGS = require(
  "../../utils/constants/authentication-strings"
);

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

  const { SELECT, UPSERT } = cds.ql;

  // Resolve the database entity from your existing namespace.
  const { UserErpPreferences } = cds.entities("itc.dealer");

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
   * Retrieves the saved ERP preference for a user.
   *
   * @param {string} userId
   * @returns {Promise<object|null>}
   */
  async function getUserErpPreference(userId) {

    return SELECT.one
      .from(UserErpPreferences)
      .where({ userId });
  }

  /**
   * Saves or updates the ERP preference for a user.
   *
   * @param {string} userId
   * @param {string} erpCode
   * @returns {Promise<void>}
   */
  async function saveUserErpPreference(userId, erpCode) {

    await UPSERT
      .into(UserErpPreferences)
      .entries({
        userId,
        selectedErp: erpCode
      });

    authLogger.info(
      STRINGS.LOG_MESSAGES.ERP_SELECTION_SUCCESS,
      {
        event: STRINGS.EVENTS.UPDATE_ERP_PREFERENCE,
        outcome: STRINGS.LOG_OUTCOMES.SUCCESS,
        userId,
        selectedErp: erpCode
      }
    );
  }

  /**
   * Builds the authenticated user's portal context.
   *
   * @param {object} req
   * @param {string|null} chosenCode
   * @returns {Promise<object>}
   */
  async function buildUserContext(req, chosenCode = null) {

    const userId = req.user.id;

    // Resolve ERP systems authorized for the user.
    const allowedErps = erp.getAllowedErps(req.user);

    // Retrieve the user's previously saved ERP preference.
    const preference = await getUserErpPreference(userId);

    const lastErp = normalizeErpCode(
      preference?.selectedErp
    );

    // Explicit selection > request header > saved preference.
    const requestedErp = normalizeErpCode(
      chosenCode
        ?? req.headers?.[STRINGS.HEADERS.ERP]
        ?? lastErp
    );

    // Resolve the selected ERP against authorized systems.
    const selectedErp = erp.pickErp(
      allowedErps,
      requestedErp
    );

    // Resolve application roles and scopes.
    const applicationRoles = getApplicationRoles(req.user);

    const scopes = erp.scopesFor(req.user);

    const userContext = {

      userId,

      roles: applicationRoles,

      scopes,

      erpOptions: allowedErps.map((system) => ({
        code: system.code,
        label: system.label,
        enabled: true,
        service: system.service
      })),

      selectedErp: selectedErp?.code ?? null,

      lastErp,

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
        lastErp: userContext.lastErp,
        needsSelection: userContext.needsSelection
      }
    );

    return userContext;
  }

  /**
   * Retrieves the authenticated user's portal context.
   *
   * Function: getUserContext()
   */
  this.on(
    STRINGS.EVENTS.GET_USER_CONTEXT,
    async (req) => {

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
    }
  );

  /**
   * Updates the selected ERP preference for the authenticated user.
   *
   * Action: updateErpPreference(erp)
   */
  this.on(
    STRINGS.EVENTS.UPDATE_ERP_PREFERENCE,
    async (req) => {

      const userId = req.user.id;

      const selectedCode = normalizeErpCode(
        req.data?.erp
      );

      // Step 1: Validate ERP input.
      if (!selectedCode) {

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

      // Step 2: Resolve ERP systems authorized for this user.
      const allowedErps = erp.getAllowedErps(req.user);

      // Step 3: Verify the requested ERP is authorized.
      const authorizedErp = allowedErps.find(
        (system) =>
          normalizeErpCode(system.code) === selectedCode
      );

      if (!authorizedErp) {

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

      // Step 4: Persist the authorized ERP preference.
      await saveUserErpPreference(
        userId,
        authorizedErp.code
      );

      // Step 5: Return the updated user context.
      return buildUserContext(
        req,
        authorizedErp.code
      );
    }
  );

});
