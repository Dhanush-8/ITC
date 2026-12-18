
"use strict";

const EVENTS = Object.freeze({
    GET_PAYMENTS: "getPayments",
    GET_PAYMENT: "getPayment",
});

const LOG_CATEGORY = "itc-finance";

const LOG_MESSAGES = Object.freeze({
    GET_PAYMENTS_STARTED: "Fetching payments started",
    GET_PAYMENTS_FILTERS: "Applying payment search filters",
    GET_PAYMENTS_DB_SUCCESS: "Payments retrieved successfully",
    GET_PAYMENTS_ABAP_STARTED: "Fetching payment statuses from ABAP",
    GET_PAYMENTS_ABAP_SUCCESS: "Payment statuses retrieved successfully",
    GET_PAYMENTS_COMPLETED: "Fetching payments completed",

    GET_PAYMENT_STARTED: "Fetching payment details started",
    GET_PAYMENT_DB_SUCCESS: "Payment details retrieved successfully",
    GET_PAYMENT_ABAP_STARTED: "Fetching payment status from ABAP",
    GET_PAYMENT_ABAP_SUCCESS: "Payment status retrieved successfully",
    GET_PAYMENT_COMPLETED: "Fetching payment details completed",

    PAYMENT_NOT_FOUND: "Payment not found",
    PAYMENT_STATUS_NOT_FOUND: "Payment status not found in ABAP",

    DATABASE_QUERY_FAILED: "Payment database query failed",
    ABAP_CALL_FAILED: "Failed to retrieve payment status from ABAP",
    PAYMENT_PROCESSING_FAILED: "Payment processing failed",
});

const ERRORS = Object.freeze({
    PAYMENT_NOT_FOUND: {
        code: "PAYMENT_NOT_FOUND",
        message: "The requested payment was not found",
        status: 404,
    },

    PAYMENT_STATUS_UNAVAILABLE: {
        code: "PAYMENT_STATUS_UNAVAILABLE",
        message: "Unable to retrieve payment status",
        status: 502,
    },

    DATABASE_QUERY_FAILED: {
        code: "PAYMENT_DATABASE_ERROR",
        message: "Unable to retrieve payment information",
        status: 500,
    },

    ABAP_CALL_FAILED: {
        code: "PAYMENT_ABAP_ERROR",
        message: "Unable to retrieve payment status from SAP",
        status: 502,
    },

    INVALID_PAYMENT_ID: {
        code: "INVALID_PAYMENT_ID",
        message: "Invalid payment ID supplied",
        status: 400,
    },
});

const FILTERS = Object.freeze({
    CUSTOMER: "customer",
    PAYMENT_TYPE: "paymentType",
    SUBMITTED_DATE_FROM: "submittedDateFrom",
    SUBMITTED_DATE_TO: "submittedDateTo",
    PAYMENT_DATE_FROM: "paymentDateFrom",
    PAYMENT_DATE_TO: "paymentDateTo",
    STATUS: "status",
});

const FIELDS = Object.freeze({
    ID: "ID",
    PAYMENT_REFERENCE_NO: "paymentReferenceNo",
    CUSTOMER_ID: "customerId",
    PAYMENT_TYPE: "paymentType",
    PAYMENT_TYPE_CODE: "code",
    PAYMENT_TYPE_DESCRIPTION: "description",
    INSTRUMENT_TYPE: "instrumentType",
    INSTRUMENT_UTR_NO: "instrumentUtrNo",
    PAYMENT_DATE: "paymentDate",
    SUBMITTED_ON: "submittedOn",
    PAYMENT_AMOUNT: "paymentAmount",
    CURRENCY_CODE: "currencyCode",
    DOCUMENTS: "documents",
    DOCUMENT_COUNT: "documentCount",
    STATUS: "status",
    CREATED_AT: "createdAt",
    MODIFIED_AT: "modifiedAt",
    FILE_NAME: "fileName",
    DOCUMENT_TYPE: "documentType",
    MEDIA_TYPE: "mediaType",
    FILE_SIZE: "fileSize",
    CONTENT: "content",
    REMARKS: "remarks",
});

const RESPONSE_DEFAULTS = Object.freeze({
    SELECTED: false,
    DOCUMENT_COUNT: 0,
    DOCUMENTS: [],
});

module.exports = Object.freeze({
    EVENTS,
    LOG_CATEGORY,
    LOG_MESSAGES,
    ERRORS,
    FILTERS,
    FIELDS,
    RESPONSE_DEFAULTS,
});
