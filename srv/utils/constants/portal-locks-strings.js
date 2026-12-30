
"use strict";

/**
 * Portal Lock - Constants
 *
 * Centralized constants for:
 * 1. CAP service operations
 * 2. Lock statuses
 * 3. Authorization
 * 4. Error messages
 * 5. Structured logging
 */

const EVENTS = Object.freeze({
    CREATE_LOCK: "createLock",
    UPDATE_LOCK: "updateLock",
    GET_ALL_LOCKS: "getAllLocks",
    GET_LOCKED_STATUS: "getLockedStatus"
});

const STATUS = Object.freeze({
    LOCKED: "LOCKED",
    RELEASED: "RELEASED"
});

const AUTHORIZATION = Object.freeze({
    SCOPE: "Claim.PortalLock",
    ROLE: "SuperUser",
    ROLE_COLLECTION: "ITC_Super_User_RC"
});

const LOG_CATEGORY = "itc-portal-locks";

const LOG_MESSAGES = Object.freeze({
    CREATE_LOCK_REQUEST: "Portal lock creation requested",
    CREATE_LOCK_SUCCESS: "Portal lock created successfully",

    UPDATE_LOCK_REQUEST: "Portal lock release requested",
    UPDATE_LOCK_SUCCESS: "Portal lock released successfully",

    GET_ALL_LOCKS_REQUEST: "Portal lock records retrieval requested",
    GET_ALL_LOCKS_SUCCESS: "Portal lock records retrieved successfully",

    GET_LOCKED_STATUS_REQUEST: "Portal lock status check requested",
    GET_LOCKED_STATUS_SUCCESS: "Portal lock status retrieved successfully",

    VALIDATION_FAILED: "Portal lock request validation failed",
    AUTHORIZATION_FAILED: "Portal lock authorization failed",
    DATABASE_OPERATION_FAILED: "Portal lock database operation failed"
});

const ERRORS = Object.freeze({
    INVALID_END_DATE: "Lock end date and time must be in the future",
    REMARKS_REQUIRED: "Remarks are required to create a portal lock",
    LOCK_NOT_FOUND: "Portal lock record not found",
    LOCK_ALREADY_RELEASED: "Portal lock has already been released",
    INVALID_LOCK_STATUS: "Invalid portal lock status",
    INVALID_SALES_OFFICE: "Invalid sales office",
    UNAUTHORIZED: "User is not authorized to perform this operation"
});

module.exports = Object.freeze({
    EVENTS,
    STATUS,
    AUTHORIZATION,
    LOG_CATEGORY,
    LOG_MESSAGES,
    ERRORS
});
