"use strict";

module.exports = Object.freeze({
    ERRORS: Object.freeze({
        AUTHENTICATED_USER_REQUIRED: "An authenticated user is required",
        CUSTOMER_ID_NOT_RESOLVED:
            "The logged-in user's customer ID could not be resolved",
        USER_ID_MISMATCH:
            "userId must match the logged-in user's customer ID",
    }),
});
