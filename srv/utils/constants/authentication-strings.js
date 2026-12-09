
"use strict";

module.exports = Object.freeze({

  EVENTS: Object.freeze({
    GET_USER_CONTEXT: "getUserContext",
    UPDATE_ERP_PREFERENCE: "updateErpPreference",
  }),

  HEADERS: Object.freeze({
    ERP: "x-erp",
  }),

  LOG_CATEGORY: "itc-authentication",

  LOG_MODULES: Object.freeze({
    AUTHENTICATION: "Authentication",
    AUTHORIZATION: "Authorization",
  }),

  LOG_EVENTS: Object.freeze({
    AUTHENTICATION_SUCCESS: "AUTHENTICATION_SUCCESS",
    USER_CONTEXT_REQUEST: "USER_CONTEXT_REQUEST",
    USER_CONTEXT_RESOLVED: "USER_CONTEXT_RESOLVED",
    ERP_SELECTION_REJECTED: "ERP_SELECTION_REJECTED",
    ERP_AUTHORIZATION_GRANTED: "ERP_AUTHORIZATION_GRANTED",
    ERP_AUTHORIZATION_DENIED: "ERP_AUTHORIZATION_DENIED",
  }),

  LOG_MESSAGES: Object.freeze({
    AUTHENTICATED_USER_ACCEPTED: "Authenticated user accepted",
    USER_CONTEXT_REQUESTED: "User context requested",
    USER_CONTEXT_RESOLVED: "User portal context resolved",
    ERP_SELECTION_SUCCESS: "ERP selected",
    ERP_SELECTION_UNAUTHORIZED: "Unauthorized ERP selection attempt",
    ERP_SELECTION_REJECTED: "ERP selection rejected",
    ERP_AUTHORIZATION_GRANTED: "ERP authorization granted",
    ERP_AUTHORIZATION_DENIED: "ERP authorization denied",
  }),

  LOG_OUTCOMES: Object.freeze({
    SUCCESS: "SUCCESS",
    FAILURE: "FAILURE",
    DENIED: "DENIED",
  }),

  LOG_REASONS: Object.freeze({
    ERP_REQUIRED: "ERP_REQUIRED",
    ERP_NOT_ALLOWED: "ERP_NOT_ALLOWED",
    MISSING_ROLE: "MISSING_ROLE",
    MISSING_SCOPE: "MISSING_SCOPE",
    INVALID_TOKEN: "INVALID_TOKEN",
    EXPIRED_TOKEN: "EXPIRED_TOKEN",
    MISSING_TOKEN: "MISSING_TOKEN",
  }),

  ERRORS: Object.freeze({
    ERP_REQUIRED: "A valid ERP code is required",
    ERP_NOT_ALLOWED: "The selected ERP is not allowed for this user",
    NO_ERP_AVAILABLE: "No ERP system available for this user",
    ERP_SELECTION_REQUIRED: "Please select an ERP first",
  }),

});
