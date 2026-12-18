
"use strict";

const cds = require("@sap/cds");

const {
    EVENTS,
    LOG_CATEGORY,
    LOG_MESSAGES,
    ERRORS,
    RESPONSE_DEFAULTS,
} = require("./finance-strings");

const log = cds.log(LOG_CATEGORY);
const { SELECT } = cds.ql;

// -----------------------------------------------------
// Temporary ABAP Status Mock
// Replace with actual ABAP API integration later.
// -----------------------------------------------------

const ABAP_STATUS_BY_REFERENCE = Object.freeze({
    "PAY-2026-0001": "Approved",
    "ADJ-2026-0002": "Pending",
    "INV-2026-0003": "Submitted",
    "CN-2026-0004": "Approved",
    "DN-2026-0005": "Rejected",
    "PAY-2026-0006": "Draft",
    "ADJ-2026-0007": "Approved",
    "PAY-2026-0008": "Pending",
});

async function fetchPaymentStatuses(paymentReferences) {
    // TODO: Replace with actual SAP ABAP API call.

    const statuses = {};

    for (const reference of paymentReferences) {
        if (ABAP_STATUS_BY_REFERENCE[reference]) {
            statuses[reference] = ABAP_STATUS_BY_REFERENCE[reference];
        }
    }

    return statuses;
}

// -----------------------------------------------------
// Logging Helpers
// -----------------------------------------------------

function getCorrelationId() {
    return cds.context?.id || null;
}

function logInfo(message, data = {}) {
    log.info(message, {
        category: LOG_CATEGORY,
        correlationId: getCorrelationId(),
        ...data,
    });
}

function logWarn(message, data = {}) {
    log.warn(message, {
        category: LOG_CATEGORY,
        correlationId: getCorrelationId(),
        ...data,
    });
}

function logError(message, error, data = {}) {
    log.error(message, {
        category: LOG_CATEGORY,
        correlationId: getCorrelationId(),
        error: error?.message,
        ...data,
    });
}

// -----------------------------------------------------
// Common Helpers
// -----------------------------------------------------

function normalizeText(value) {
    return String(value ?? "").trim().toLowerCase();
}

function getPaymentReference(payment) {
    return payment.paymentReferenceNo ?? payment.refNo;
}

function getPaymentTypeValue(payment) {
    const type = payment.paymentType;

    if (typeof type === "string") {
        return type;
    }

    return type?.description || type?.code || "";
}

function hasFilter(value) {
    return value !== undefined &&
        value !== null &&
        String(value).trim() !== "";
}

// -----------------------------------------------------
// Database Query Builder
// -----------------------------------------------------

function buildPaymentQuery(Payments, filters) {
    const conditions = [];

    const {
        customer,
        paymentType,
        submittedDate,
        paymentDate,
    } = filters;

    // Customer ID - partial match
    if (hasFilter(customer)) {
        conditions.push({
            customerId: {
                like: `%${customer.trim()}%`,
            },
        });
    }

    // Payment Type - exact match against master-data code
    if (hasFilter(paymentType)) {
        conditions.push({
            paymentType_code: paymentType.trim(),
        });
    }

    // Submitted Date - exact date match
    if (hasFilter(submittedDate)) {
        conditions.push({
            submittedOn: submittedDate,
        });
    }

    // Payment Date - exact date match
    if (hasFilter(paymentDate)) {
        conditions.push({
            paymentDate: paymentDate,
        });
    }

    const query = SELECT.from(Payments).columns(
        "*",
        {
            ref: ["paymentType"],
            expand: ["code", "description"],
        },
        {
            ref: ["documents"],
            expand: [
                "ID",
                "fileName",
                "documentType",
                "mediaType",
                "fileSize",
                "createdAt",
            ],
        }
    );

    // All supplied database filters use AND logic.
    if (conditions.length > 0) {
        query.where({
            and: conditions,
        });
    }

    return query;
}

// -----------------------------------------------------
// Response Mapping
// -----------------------------------------------------

function toPaymentDocumentRow(document) {
    return {
        ID: document.ID,
        fileName: document.fileName,
        documentType: document.documentType,
        mediaType: document.mediaType,
        fileSize: document.fileSize,
        uploadedOn: document.createdAt,
    };
}

function toPaymentRow(payment, status) {
    const documents = payment.documents || [];

    return {
        ID: payment.ID,

        selected: RESPONSE_DEFAULTS.SELECTED,

        refNo: getPaymentReference(payment),
        customer: payment.customerId,

        submittedOn: payment.submittedOn,
        paymentType: getPaymentTypeValue(payment),

        instrumentType: payment.instrumentType,
        instrumentUtrNo: payment.instrumentUtrNo,

        paymentDate: payment.paymentDate,
        amount: payment.paymentAmount,
        currency: payment.currencyCode,

        documentCount: documents.length,
        documents: documents.map(toPaymentDocumentRow),

        // Status is exclusively sourced from ABAP.
        status: status ?? null,

        lastUpdated: payment.modifiedAt,
        remarks: payment.remarks,
    };
}

// -----------------------------------------------------
// Database Retrieval
// -----------------------------------------------------

async function findPayments(req, Payments, filters) {
    const query = buildPaymentQuery(Payments, filters);

    return cds.tx(req).run(query);
}

async function findPaymentById(req, Payments, ID) {
    const query = buildPaymentQuery(Payments, {});

    query.where({
        ID,
    });

    const payments = await cds.tx(req).run(query);

    return payments[0] || null;
}

// -----------------------------------------------------
// Finance Service Handlers
// -----------------------------------------------------

module.exports = cds.service.impl(function () {

    const db = cds.entities("itc.finance");
    const Payments = db.Payments;

    // =================================================
    // GET PAYMENTS
    // =================================================

    this.on(EVENTS.GET_PAYMENTS, async (req) => {
        const filters = req.data || {};

        logInfo(LOG_MESSAGES.GET_PAYMENTS_STARTED);

        // Count supplied filters
        const filterCount = [
            filters.customer,
            filters.paymentType,
            filters.submittedDate,
            filters.paymentDate,
            filters.status,
        ].filter(hasFilter).length;

        logInfo(LOG_MESSAGES.GET_PAYMENTS_FILTERS, {
            filterCount,
        });

        // Step 1: Retrieve filtered payments from HANA
        let payments;

        try {
            payments = await findPayments(
                req,
                Payments,
                filters
            );

            logInfo(LOG_MESSAGES.GET_PAYMENTS_DB_SUCCESS, {
                paymentCount: payments.length,
            });

        } catch (error) {
            logError(
                LOG_MESSAGES.DATABASE_QUERY_FAILED,
                error,
                {
                    event: EVENTS.GET_PAYMENTS,
                }
            );

            return req.reject(
                ERRORS.DATABASE_QUERY_FAILED.status,
                ERRORS.DATABASE_QUERY_FAILED.code,
                ERRORS.DATABASE_QUERY_FAILED.message
            );
        }

        // Step 2: Fetch statuses from ABAP
        let statusMap;

        try {
            logInfo(LOG_MESSAGES.GET_PAYMENTS_ABAP_STARTED, {
                paymentCount: payments.length,
            });

            const paymentReferences = [
                ...new Set(
                    payments
                        .map(getPaymentReference)
                        .filter(Boolean)
                ),
            ];

            statusMap = await fetchPaymentStatuses(
                paymentReferences
            );

            logInfo(LOG_MESSAGES.GET_PAYMENTS_ABAP_SUCCESS, {
                statusCount: Object.keys(statusMap).length,
            });

        } catch (error) {
            logError(
                LOG_MESSAGES.ABAP_CALL_FAILED,
                error,
                {
                    event: EVENTS.GET_PAYMENTS,
                }
            );

            return req.reject(
                ERRORS.ABAP_CALL_FAILED.status,
                ERRORS.ABAP_CALL_FAILED.code,
                ERRORS.ABAP_CALL_FAILED.message
            );
        }

        // Step 3: Map database records and ABAP statuses
        let result = payments.map(payment => {
            const reference = getPaymentReference(payment);

            return toPaymentRow(
                payment,
                statusMap[reference]
            );
        });

        // Step 4: Apply status filter after ABAP enrichment
        if (hasFilter(filters.status)) {
            const requestedStatus = normalizeText(filters.status);

            result = result.filter(payment =>
                normalizeText(payment.status) === requestedStatus
            );
        }

        logInfo(LOG_MESSAGES.GET_PAYMENTS_COMPLETED, {
            paymentCount: result.length,
        });

        return result;
    });

    // =================================================
    // GET PAYMENT BY ID
    // =================================================

    this.on(EVENTS.GET_PAYMENT, async (req) => {
        const { ID } = req.data || {};

        if (!ID) {
            return req.reject(
                ERRORS.INVALID_PAYMENT_ID.status,
                ERRORS.INVALID_PAYMENT_ID.code,
                ERRORS.INVALID_PAYMENT_ID.message
            );
        }

        logInfo(LOG_MESSAGES.GET_PAYMENT_STARTED);

        // Step 1: Retrieve payment from HANA
        let payment;

        try {
            payment = await findPaymentById(
                req,
                Payments,
                ID
            );

        } catch (error) {
            logError(
                LOG_MESSAGES.DATABASE_QUERY_FAILED,
                error,
                {
                    event: EVENTS.GET_PAYMENT,
                }
            );

            return req.reject(
                ERRORS.DATABASE_QUERY_FAILED.status,
                ERRORS.DATABASE_QUERY_FAILED.code,
                ERRORS.DATABASE_QUERY_FAILED.message
            );
        }

        if (!payment) {
            logWarn(LOG_MESSAGES.PAYMENT_NOT_FOUND);

            return req.reject(
                ERRORS.PAYMENT_NOT_FOUND.status,
                ERRORS.PAYMENT_NOT_FOUND.code,
                ERRORS.PAYMENT_NOT_FOUND.message
            );
        }

        logInfo(LOG_MESSAGES.GET_PAYMENT_DB_SUCCESS);

        // Step 2: Retrieve status from ABAP
        let status;

        try {
            logInfo(LOG_MESSAGES.GET_PAYMENT_ABAP_STARTED);

            const reference = getPaymentReference(payment);

            const statusMap = await fetchPaymentStatuses(
                reference ? [reference] : []
            );

            status = reference
                ? statusMap[reference]
                : null;

            logInfo(LOG_MESSAGES.GET_PAYMENT_ABAP_SUCCESS, {
                statusAvailable: Boolean(status),
            });

        } catch (error) {
            logError(
                LOG_MESSAGES.ABAP_CALL_FAILED,
                error,
                {
                    event: EVENTS.GET_PAYMENT,
                }
            );

            return req.reject(
                ERRORS.ABAP_CALL_FAILED.status,
                ERRORS.ABAP_CALL_FAILED.code,
                ERRORS.ABAP_CALL_FAILED.message
            );
        }

        // Step 3: Map response
        const result = toPaymentRow(payment, status);

        logInfo(LOG_MESSAGES.GET_PAYMENT_COMPLETED);

        return result;
    });
});
