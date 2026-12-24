
"use strict";

const cds = require("@sap/cds");

const {
    EVENTS,
    STATUS,
    AUTHORIZATION,
    LOG_CATEGORY,
    LOG_MESSAGES,
    ERRORS
} = require("../../utils/constants/portal-locks-strings");

const {
    getApplicationRoles
} = require("../../utils/commons/authorization");

const {
    getLogger
} = require("../../lib/logging/logger");

// Initialize the Portal Lock module logger.
const LOG = getLogger(LOG_CATEGORY);

module.exports = cds.service.impl(function () {

    const { SELECT, INSERT, UPDATE } = cds.ql;

    // Resolve the database entity after CAP has loaded the model.
    const { PortalLocks } = cds.entities("itc.dealer");

    // =========================================================
    // COMMON HELPERS
    // =========================================================

    /**
     * Retrieves the CAP request correlation ID.
     *
     * @param {object} req CAP request
     * @returns {string|null}
     */
    function getCorrelationId(req) {
        return cds.context?.id || req.id || null;
    }

    /**
     * Retrieves the authenticated user ID.
     *
     * @param {object} req CAP request
     * @returns {string|null}
     */
    function getUserId(req) {
        return req.user?.id || null;
    }

    /**
     * Writes an informational log using the project logging convention.
     *
     * @param {object} req CAP request
     * @param {string} event Event identifier
     * @param {string} message Log message
     * @param {object} additionalData Additional structured fields
     */
    function logInfo(req, event, message, additionalData = {}) {

        LOG.info(message, {
            event,
            correlationId: getCorrelationId(req),
            userId: getUserId(req),
            ...additionalData
        });
    }

    /**
     * Writes a warning log using the project logging convention.
     *
     * @param {object} req CAP request
     * @param {string} event Event identifier
     * @param {string} message Log message
     * @param {object} additionalData Additional structured fields
     */
    function logWarn(req, event, message, additionalData = {}) {

        LOG.warn(message, {
            event,
            correlationId: getCorrelationId(req),
            userId: getUserId(req),
            ...additionalData
        });
    }

    /**
     * Writes an error log without exposing sensitive request data.
     *
     * @param {object} req CAP request
     * @param {string} event Event identifier
     * @param {string} message Log message
     * @param {Error} error Error object
     */
    function logError(req, event, message, error) {

        LOG.error(message, {
            event,
            correlationId: getCorrelationId(req),
            userId: getUserId(req),
            error: error?.message
        });
    }

    /**
     * Validates that the authenticated user belongs to the
     * configured SuperUser role collection.
     *
     * The Claim.PortalLock scope is independently enforced by
     * the CDS @requires annotation on management operations.
     *
     * @param {object} req CAP request
     */
    function validateSuperUser(req) {

        const userId = getUserId(req);

        const roleCollections = getApplicationRoles(req.user);

        const isSuperUser = roleCollections.includes(
            AUTHORIZATION.ROLE_COLLECTION
        );

        if (!isSuperUser) {

            logWarn(
                req,
                EVENTS.AUTHORIZATION_FAILED,
                LOG_MESSAGES.AUTHORIZATION_FAILED,
                {
                    requiredRoleCollection:
                        AUTHORIZATION.ROLE_COLLECTION
                }
            );

            return req.reject(
                403,
                ERRORS.UNAUTHORIZED
            );
        }

        return true;
    }

    /**
     * Executes a filtered lock-record query.
     *
     * @param {object} filters CAP query filters
     * @returns {Promise<Array>}
     */
    async function fetchLocks(filters = {}) {

        let query = SELECT.from(PortalLocks);

        if (Object.keys(filters).length > 0) {
            query = query.where(filters);
        }

        query = query.orderBy({
            ref: ["StartDateTime"],
            sort: "desc"
        });

        return cds.db.run(query);
    }

    /**
     * Validates and normalizes the sales office code.
     *
     * NULL is allowed only when explicitly permitted.
     *
     * @param {string|null|undefined} salesOffice
     * @param {boolean} allowNull
     * @returns {string|null}
     */
    function normalizeSalesOffice(salesOffice, allowNull = false) {

        if (salesOffice === undefined || salesOffice === null) {

            if (allowNull) {
                return null;
            }

            return null;
        }

        if (
            typeof salesOffice !== "string" ||
            !salesOffice.trim() ||
            salesOffice.trim().length > 10
        ) {
            return null;
        }

        return salesOffice.trim();
    }

    // =========================================================
    // 1. CREATE LOCK
    // =========================================================

    this.on(EVENTS.CREATE_LOCK, async (req) => {

        logInfo(
            req,
            EVENTS.CREATE_LOCK,
            LOG_MESSAGES.CREATE_LOCK_REQUEST
        );

        // Verify SuperUser role collection.
        validateSuperUser(req);

        const {
            endDateTime,
            remarks,
            salesOffice
        } = req.data;

        // Validate the lock end date/time.
        const parsedEndDate = new Date(endDateTime);

        if (
            !endDateTime ||
            Number.isNaN(parsedEndDate.getTime()) ||
            parsedEndDate <= new Date()
        ) {

            logWarn(
                req,
                EVENTS.CREATE_LOCK,
                LOG_MESSAGES.VALIDATION_FAILED,
                {
                    reason: ERRORS.INVALID_END_DATE
                }
            );

            return req.reject(
                400,
                ERRORS.INVALID_END_DATE
            );
        }

        // Validate mandatory remarks.
        if (
            typeof remarks !== "string" ||
            !remarks.trim()
        ) {

            logWarn(
                req,
                EVENTS.CREATE_LOCK,
                LOG_MESSAGES.VALIDATION_FAILED,
                {
                    reason: ERRORS.REMARKS_REQUIRED
                }
            );

            return req.reject(
                400,
                ERRORS.REMARKS_REQUIRED
            );
        }

        // Validate optional sales office.
        // NULL represents a global portal lock.
        let normalizedSalesOffice = null;

        if (salesOffice !== undefined && salesOffice !== null) {

            normalizedSalesOffice = normalizeSalesOffice(
                salesOffice
            );

            if (!normalizedSalesOffice) {

                logWarn(
                    req,
                    EVENTS.CREATE_LOCK,
                    LOG_MESSAGES.VALIDATION_FAILED,
                    {
                        reason: ERRORS.INVALID_SALES_OFFICE
                    }
                );

                return req.reject(
                    400,
                    ERRORS.INVALID_SALES_OFFICE
                );
            }
        }

        const userId = getUserId(req);

        if (!userId) {
            return req.reject(401, "Authenticated user information is unavailable");
        }

        const currentDateTime = new Date();
        const lockID = cds.utils.uuid();

        try {

            // Insert the new portal lock.
            // CAP managed fields are populated explicitly because
            // this operation uses a direct CQN INSERT.
            await INSERT.into(PortalLocks).entries({

                ID: lockID,

                StartDateTime: currentDateTime,

                EndDateTime: parsedEndDate,

                Remarks: remarks.trim(),

                Status: STATUS.LOCKED,

                SalesOffice: normalizedSalesOffice,

                createdAt: currentDateTime,
                createdBy: userId,

                modifiedAt: currentDateTime,
                modifiedBy: userId

            });

            // Retrieve the newly created record.
            const createdLock = await SELECT.one
                .from(PortalLocks)
                .where({
                    ID: lockID
                });

            logInfo(
                req,
                EVENTS.CREATE_LOCK,
                LOG_MESSAGES.CREATE_LOCK_SUCCESS,
                {
                    lockID,
                    salesOffice: normalizedSalesOffice,
                    status: STATUS.LOCKED
                }
            );

            return createdLock;

        } catch (error) {

            logError(
                req,
                EVENTS.CREATE_LOCK,
                LOG_MESSAGES.DATABASE_OPERATION_FAILED,
                error
            );

            throw error;
        }
    });


    // =========================================================
    // 2. UPDATE LOCK - RELEASE LOCK
    // =========================================================

    this.on(EVENTS.UPDATE_LOCK, async (req) => {

        logInfo(
            req,
            EVENTS.UPDATE_LOCK,
            LOG_MESSAGES.UPDATE_LOCK_REQUEST
        );

        // Verify SuperUser role collection.
        validateSuperUser(req);

        const { keyID } = req.data;

        // Validate the lock identifier.
        if (!keyID) {

            logWarn(
                req,
                EVENTS.UPDATE_LOCK,
                LOG_MESSAGES.VALIDATION_FAILED,
                {
                    reason: ERRORS.LOCK_NOT_FOUND
                }
            );

            return req.reject(
                400,
                ERRORS.LOCK_NOT_FOUND
            );
        }

        let existingLock;

        try {

            // Retrieve the requested lock.
            existingLock = await SELECT.one
                .from(PortalLocks)
                .where({
                    ID: keyID
                });

        } catch (error) {

            logError(
                req,
                EVENTS.UPDATE_LOCK,
                LOG_MESSAGES.DATABASE_OPERATION_FAILED,
                error
            );

            throw error;
        }

        // Verify that the requested lock exists.
        if (!existingLock) {

            logWarn(
                req,
                EVENTS.UPDATE_LOCK,
                LOG_MESSAGES.VALIDATION_FAILED,
                {
                    keyID,
                    reason: ERRORS.LOCK_NOT_FOUND
                }
            );

            return req.reject(
                404,
                ERRORS.LOCK_NOT_FOUND
            );
        }

        // Prevent releasing an already released lock.
        if (existingLock.Status === STATUS.RELEASED) {

            logWarn(
                req,
                EVENTS.UPDATE_LOCK,
                LOG_MESSAGES.VALIDATION_FAILED,
                {
                    keyID,
                    reason: ERRORS.LOCK_ALREADY_RELEASED
                }
            );

            return req.reject(
                400,
                ERRORS.LOCK_ALREADY_RELEASED
            );
        }

        if (existingLock.Status !== STATUS.LOCKED) {

            logWarn(
                req,
                EVENTS.UPDATE_LOCK,
                LOG_MESSAGES.VALIDATION_FAILED,
                {
                    keyID,
                    reason: ERRORS.INVALID_LOCK_STATUS
                }
            );

            return req.reject(
                400,
                ERRORS.INVALID_LOCK_STATUS
            );
        }

        try {

            const updatedAt = new Date();

            // Release only the requested lock.
            // The status condition prevents overwriting a lock
            // that has already been released by another request.
            const affectedRows = await UPDATE(PortalLocks)
                .set({

                    Status: STATUS.RELEASED,

                    modifiedAt: updatedAt,

                    modifiedBy: getUserId(req)

                })
                .where({
                    ID: keyID,
                    Status: STATUS.LOCKED
                });

            // CAP CQN UPDATE returns the affected row count.
            if (affectedRows === 0) {

                logWarn(
                    req,
                    EVENTS.UPDATE_LOCK,
                    LOG_MESSAGES.VALIDATION_FAILED,
                    {
                        keyID,
                        reason: ERRORS.LOCK_ALREADY_RELEASED
                    }
                );

                return req.reject(
                    409,
                    ERRORS.LOCK_ALREADY_RELEASED
                );
            }

            // Retrieve the released record.
            const releasedLock = await SELECT.one
                .from(PortalLocks)
                .where({
                    ID: keyID
                });

            logInfo(
                req,
                EVENTS.UPDATE_LOCK,
                LOG_MESSAGES.UPDATE_LOCK_SUCCESS,
                {
                    keyID,
                    status: STATUS.RELEASED
                }
            );

            return releasedLock;

        } catch (error) {

            // Do not convert CAP business errors into database errors.
            if (error.statusCode || error.status) {
                throw error;
            }

            logError(
                req,
                EVENTS.UPDATE_LOCK,
                LOG_MESSAGES.DATABASE_OPERATION_FAILED,
                error
            );

            throw error;
        }
    });


    // =========================================================
    // 3. GET ALL LOCK RECORDS
    // =========================================================

    this.on(EVENTS.GET_ALL_LOCKS, async (req) => {

        logInfo(
            req,
            EVENTS.GET_ALL_LOCKS,
            LOG_MESSAGES.GET_ALL_LOCKS_REQUEST
        );

        // Only SuperUsers can retrieve lock management records.
        validateSuperUser(req);

        const {
            status,
            salesOffice
        } = req.data || {};

        // Validate optional status filter.
        if (
            status &&
            !Object.values(STATUS).includes(status)
        ) {

            logWarn(
                req,
                EVENTS.GET_ALL_LOCKS,
                LOG_MESSAGES.VALIDATION_FAILED,
                {
                    reason: ERRORS.INVALID_LOCK_STATUS
                }
            );

            return req.reject(
                400,
                ERRORS.INVALID_LOCK_STATUS
            );
        }

        // Validate optional sales office filter.
        let normalizedSalesOffice = null;

        if (salesOffice !== undefined && salesOffice !== null) {

            normalizedSalesOffice = normalizeSalesOffice(
                salesOffice
            );

            if (!normalizedSalesOffice) {

                logWarn(
                    req,
                    EVENTS.GET_ALL_LOCKS,
                    LOG_MESSAGES.VALIDATION_FAILED,
                    {
                        reason: ERRORS.INVALID_SALES_OFFICE
                    }
                );

                return req.reject(
                    400,
                    ERRORS.INVALID_SALES_OFFICE
                );
            }
        }

        try {

            // Apply the status filter at database level.
            const filters = {};

            if (status) {
                filters.Status = status;
            }

            let lockRecords;

            if (normalizedSalesOffice) {

                // A sales-office-specific retrieval includes:
                // 1. Locks created for the requested office.
                // 2. Global locks applicable to that office.

                const [
                    officeLocks,
                    globalLocks
                ] = await Promise.all([

                    fetchLocks({
                        ...filters,
                        SalesOffice: normalizedSalesOffice
                    }),

                    fetchLocks({
                        ...filters,
                        SalesOffice: null
                    })

                ]);

                lockRecords = [
                    ...officeLocks,
                    ...globalLocks
                ];

                // Keep the combined result newest first.
                lockRecords.sort(
                    (a, b) =>
                        new Date(b.StartDateTime).getTime() -
                        new Date(a.StartDateTime).getTime()
                );

            } else {

                // No office filter: retrieve all lock records.
                lockRecords = await fetchLocks(filters);
            }

            logInfo(
                req,
                EVENTS.GET_ALL_LOCKS,
                LOG_MESSAGES.GET_ALL_LOCKS_SUCCESS,
                {
                    recordCount: lockRecords.length,
                    status: status || null,
                    salesOffice: normalizedSalesOffice
                }
            );

            return lockRecords;

        } catch (error) {

            logError(
                req,
                EVENTS.GET_ALL_LOCKS,
                LOG_MESSAGES.DATABASE_OPERATION_FAILED,
                error
            );

            throw error;
        }
    });


    // =========================================================
    // 4. GET LOCKED STATUS
    // =========================================================

    

this.on(EVENTS.GET_LOCKED_STATUS, async (req) => {

    const { salesOffice } = req.data || {};

    logInfo(
        req,
        EVENTS.GET_LOCKED_STATUS,
        LOG_MESSAGES.GET_LOCKED_STATUS_REQUEST,
        { salesOffice: salesOffice || null }
    );

    // Sales office is optional.
    // If supplied, normalize and validate it.
    if (
        salesOffice !== undefined &&
        salesOffice !== null &&
        typeof salesOffice !== "string"
    ) {
        logWarn(
            req,
            EVENTS.GET_LOCKED_STATUS,
            LOG_MESSAGES.VALIDATION_FAILED,
            { reason: ERRORS.INVALID_SALES_OFFICE }
        );

        return req.reject(400, ERRORS.INVALID_SALES_OFFICE);
    }

    const hasSalesOffice =
        typeof salesOffice === "string" && salesOffice.trim().length > 0;

    const normalizedSalesOffice = hasSalesOffice
        ? normalizeSalesOffice(salesOffice)
        : null;

    if (hasSalesOffice && !normalizedSalesOffice) {

        logWarn(
            req,
            EVENTS.GET_LOCKED_STATUS,
            LOG_MESSAGES.VALIDATION_FAILED,
            { reason: ERRORS.INVALID_SALES_OFFICE }
        );

        return req.reject(400, ERRORS.INVALID_SALES_OFFICE);
    }

    try {

        const currentDateTime = new Date();

        // An effective lock must:
        // 1. Have LOCKED status.
        // 2. Have started.
        // 3. Have an end date/time later than now.
        const activeLockFilters = {
            Status: STATUS.LOCKED,
            StartDateTime: {
                "<=": currentDateTime
            },
            EndDateTime: {
                ">": currentDateTime
            }
        };

        // First, check for a global lock.
        const globalLock = await SELECT.one
            .from(PortalLocks)
            .where({
                ...activeLockFilters,
                SalesOffice: null
            });

        if (globalLock) {

            logInfo(
                req,
                EVENTS.GET_LOCKED_STATUS,
                LOG_MESSAGES.GET_LOCKED_STATUS_SUCCESS,
                {
                    salesOffice: normalizedSalesOffice,
                    isLocked: true,
                    lockID: globalLock.ID,
                    lockType: "GLOBAL"
                }
            );

            return {
                isLocked: true,
                startDateTime: globalLock.StartDateTime,
                endDateTime: globalLock.EndDateTime
            };
        }

        // If no sales office was supplied, the general
        // check is complete. No global lock was found.
        if (!normalizedSalesOffice) {

            logInfo(
                req,
                EVENTS.GET_LOCKED_STATUS,
                LOG_MESSAGES.GET_LOCKED_STATUS_SUCCESS,
                {
                    salesOffice: null,
                    isLocked: false,
                    lockType: null
                }
            );

            return {
                isLocked: false,
                startDateTime: null,
                endDateTime: null
            };
        }

        // Check for an active lock specific to this office.
        const officeLock = await SELECT.one
            .from(PortalLocks)
            .where({
                ...activeLockFilters,
                SalesOffice: normalizedSalesOffice
            });

        const isLocked = Boolean(officeLock);

        logInfo(
            req,
            EVENTS.GET_LOCKED_STATUS,
            LOG_MESSAGES.GET_LOCKED_STATUS_SUCCESS,
            {
                salesOffice: normalizedSalesOffice,
                isLocked,
                lockID: officeLock?.ID || null,
                lockType: officeLock ? "SALES_OFFICE" : null
            }
        );

        return {
            isLocked,
            startDateTime: officeLock?.StartDateTime || null,
            endDateTime: officeLock?.EndDateTime || null
        };

    } catch (error) {

        logError(
            req,
            EVENTS.GET_LOCKED_STATUS,
            LOG_MESSAGES.DATABASE_OPERATION_FAILED,
            error
        );

        throw error;
    }
});

});
