"use strict";

module.exports = Object.freeze({
    EVENTS: Object.freeze({
        GET_LOGGED_IN_USER_CUSTOMER_ID: "getLoggedInUserCustomerId",
    }),

    LOG_MODULES: Object.freeze({
        ZDEALER_PORTAL: "ZDealerPortal",
    }),

    LOG_EVENTS: Object.freeze({
        REQUEST_REJECTED: "ZDEALER_PORTAL_REQUEST_REJECTED",
    }),

    LOG_MESSAGES: Object.freeze({
        REQUEST_REJECTED: "Dealer portal request rejected",
    }),

    LOG_OUTCOMES: Object.freeze({
        DENIED: "DENIED",
    }),

    LOG_REASONS: Object.freeze({
        TOKEN_EMAIL_REQUIRED: "TOKEN_EMAIL_REQUIRED",
        TOKEN_EMAIL_INVALID: "TOKEN_EMAIL_INVALID",
        TOKEN_EMAIL_USERNAME_TOO_LONG: "TOKEN_EMAIL_USERNAME_TOO_LONG",
        CUSTOMER_ID_NOT_FOUND: "CUSTOMER_ID_NOT_FOUND",
        MULTIPLE_CUSTOMER_IDS_FOUND: "MULTIPLE_CUSTOMER_IDS_FOUND",
    }),

    ERRORS: Object.freeze({
        TOKEN_EMAIL_REQUIRED: "Authenticated token does not contain an email",
        TOKEN_EMAIL_INVALID: "Authenticated token email is invalid",
        TOKEN_EMAIL_USERNAME_TOO_LONG:
            "Authenticated token email username is too long",
        CUSTOMER_ID_NOT_FOUND:
            "Customer ID was not found for the logged-in user",
        MULTIPLE_CUSTOMER_IDS_FOUND:
            "Multiple customer IDs were found for the logged-in user",
    }),
});
