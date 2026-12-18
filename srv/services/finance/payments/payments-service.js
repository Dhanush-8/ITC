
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
// Replace this implementation when ABAP integration
// becomes available.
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
    // Expected response:
    // {
    //     "PAY-2026-0001": "Approved",
    //     "PAY-2026-0002": "Pending"
    // }

    const statuses = {};

    for (const reference of paymentReferences) {
        if (ABAP_STATUS_BY_REFERENCE[reference]) {
            statuses[reference] = ABAP_STATUS_BY_REFERENCE[reference];
        }
    }

    return statuses;
}

// -----------------------------------------------------
// Common Logging Helpers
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

function normalizeDate(value) {
    if (!value) {
        return null;
    }

    if (value instanceof Date) {
        return value.toISOString().slice(0, 10);
    }

    return String(value).slice(0, 10);
}

function getPaymentTypeValue(payment) {
    const type = payment.paymentType;

    if (typeof type === "string") {
        return type;
    }

    return type?.description || type?.code || "";
}

function getPaymentReference(payment) {
    return payment.paymentReferenceNo ?? payment.refNo;
}

function validateDateRange(from, to, fieldName, req) {
    if (
        from &&
        to &&
        normalizeDate(from) > normalizeDate(to)
    ) {
        return req.reject(
            400,
            "INVALID_DATE_RANGE",
            `${fieldName} from-date cannot be later than to-date`
        );
    }

    return true;
}

// -----------------------------------------------------
// Database Query Helpers
// -----------------------------------------------------

function buildPaymentQuery(Payments, filters) {
    const conditions = [];

    const {
        customer,
        paymentType,
        submittedDateFrom,
        submittedDateTo,
        paymentDateFrom,
        paymentDateTo,
    } = filters;

    // Customer ID filter
    if (customer) {
        conditions.push({
            customerId: {
                like: `%${customer}%`,
            },
        });
    }

    // Payment type filter
    // paymentType is the foreign-key column generated
    // from the PaymentTypes association.
    if (paymentType) {
        conditions.push({
            paymentType_code: paymentType,
        });
    }

    // Submitted date range
    if (submittedDateFrom) {
        conditions.push({
            submittedOn: {
                ">=": submittedDateFrom,
            },
        });
    }

    if (submittedDateTo) {
        conditions.push({
            submittedOn: {
                "<=": submittedDateTo,
            },
        });
    }

    // Payment date range
    if (paymentDateFrom) {
        conditions.push({
            paymentDate: {
                ">=": paymentDateFrom,
            },
        });
    }

    if (paymentDateTo) {
        conditions.push({
            paymentDate: {
                "<=": paymentDateTo,
            },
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
// Finance Service Handlers
// -----------------------------------------------------

module.exports = cds.service.impl(function () {

    // Underlying database entities
    const db = cds.entities("itc.finance");

    const Payments = db.Payments;

    // =================================================
    // GET PAYMENTS
    // =================================================

    this.on(EVENTS.GET_PAYMENTS, async (req) => {
        const filters = req.data || {};

        try {
            logInfo(LOG_MESSAGES.GET_PAYMENTS_STARTED);

            // Step 1: Validate date ranges
            validateDateRange(
                filters.submittedDateFrom,
                filters.submittedDateTo,
                "Submitted date",
                req
            );

            validateDateRange(
                filters.paymentDateFrom,
                filters.paymentDateTo,
                "Payment date",
                req
            );

            // Step 2: Retrieve payment records from database
            logInfo(LOG_MESSAGES.GET_PAYMENTS_FILTERS, {
                filterCount: Object.values(filters).filter(
                    value =>
                        value !== undefined &&
                        value !== null &&
                        value !== ""
                ).length,
            });

            const query = buildPaymentQuery(Payments, filters);

            const payments = await cds.tx(req).run(query);

            logInfo(LOG_MESSAGES.GET_PAYMENTS_DB_SUCCESS, {
                paymentCount: payments.length,
            });

            // Step 3: Fetch payment statuses from ABAP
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

            const statusMap = await fetchPaymentStatuses(
                paymentReferences
            );

            logInfo(LOG_MESSAGES.GET_PAYMENTS_ABAP_SUCCESS, {
                statusCount: Object.keys(statusMap).length,
            });

            // Step 4: Map database records with ABAP statuses
            let result = payments.map(payment => {
                const reference = getPaymentReference(payment);

                return toPaymentRow(
                    payment,
                    statusMap[reference]
                );
            });

            // Step 5: Apply status filter after ABAP enrichment
            if (filters.status) {
                const requestedStatus = normalizeText(filters.status);

                result = result.filter(payment =>
                    normalizeText(payment.status) === requestedStatus
                );
            }

            logInfo(LOG_MESSAGES.GET_PAYMENTS_COMPLETED, {
                paymentCount: result.length,
            });

            return result;

        } catch (error) {
            logError(
                LOG_MESSAGES.PAYMENT_PROCESSING_FAILED,
                error,
                {
                    event: EVENTS.GET_PAYMENTS,
                }
            );

            // Preserve CAP-generated request errors.
            if (error?.code === "INVALID_DATE_RANGE") {
                throw error;
            }

            return req.reject(
                ERRORS.DATABASE_QUERY_FAILED.status,
                ERRORS.DATABASE_QUERY_FAILED.code,
                ERRORS.DATABASE_QUERY_FAILED.message
            );
        }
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

        let payment;

        try {
            logInfo(LOG_MESSAGES.GET_PAYMENT_STARTED);

            // Step 1: Fetch payment from database
            const query = SELECT.from(Payments)
                .columns(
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
                )
                .where({ ID });

            const payments = await cds.tx(req).run(query);

            payment = payments[0];

            if (!payment) {
                logWarn(LOG_MESSAGES.PAYMENT_NOT_FOUND);

                return req.reject(
                    ERRORS.PAYMENT_NOT_FOUND.status,
                    ERRORS.PAYMENT_NOT_FOUND.code,
                    ERRORS.PAYMENT_NOT_FOUND.message
                );
            }

            logInfo(LOG_MESSAGES.GET_PAYMENT_DB_SUCCESS);

        } catch (error) {
            // Do not convert the not-found response into a DB error.
            if (error?.code === ERRORS.PAYMENT_NOT_FOUND.code) {
                throw error;
            }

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

        try {
            // Step 2: Fetch status from ABAP
            logInfo(LOG_MESSAGES.GET_PAYMENT_ABAP_STARTED);

            const reference = getPaymentReference(payment);

            const statusMap = await fetchPaymentStatuses(
                reference ? [reference] : []
            );

            const status = reference
                ? statusMap[reference]
                : null;

            logInfo(LOG_MESSAGES.GET_PAYMENT_ABAP_SUCCESS, {
                statusAvailable: Boolean(status),
            });

            // Step 3: Map response
            const result = toPaymentRow(payment, status);

            logInfo(LOG_MESSAGES.GET_PAYMENT_COMPLETED);

            return result;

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
    });
});
