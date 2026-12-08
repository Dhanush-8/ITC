
"use strict";

module.exports = Object.freeze({

  EVENTS: {
    GET_USER_CONTEXT: "getUserContext",
    UPDATE_ERP_PREFERENCE: "updateErpPreference"
},

  HEADERS: Object.freeze({
    ERP: "x-erp",
  }),

  LOG_CATEGORY: "itc-authentication",

  ERRORS: Object.freeze({
    ERP_REQUIRED: "A valid ERP code is required",
    ERP_NOT_ALLOWED: "The selected ERP is not allowed for this user",
    NO_ERP_AVAILABLE: "No ERP system available for this user",
    ERP_SELECTION_REQUIRED: "Please select an ERP first",
  }),

  LOG_MESSAGES: Object.freeze({
    ERP_SELECTION_SUCCESS: "ERP selected",
    ERP_SELECTION_UNAUTHORIZED: "Unauthorized ERP selection attempt",
  }),

});
