
"use strict";

const EVENTS = Object.freeze({
    GET_PAYMENTS: "getPayments",
    GET_PAYMENT: "getPayment",
    SEARCH_CLAIM_INVOICES: "searchClaimInvoices",
    SUBMIT_CLAIM: "submitClaim",
});

const ENTITIES = Object.freeze({
    CLAIMS: "itc.finance.Claims",
    SUB_CLAIM_TYPES: "itc.finance.SubClaimTypes",
    CLAIM_DOCUMENTS: "itc.finance.ClaimDocuments",
    CLAIM_DOCUMENTS_PROJECTION: "ClaimDocuments",
});

const SERVICES = Object.freeze({
    PORTAL_LOCK: "PortalLockService",
    ERP: "ZDEALER_PORTAL_SRV",
});

const ERP_CLAIM_SCREEN = Object.freeze({
    PATH: "Claim_ScreenSet",
    FILTERS: Object.freeze({
        customer: "CustomerID",
        claimType: "ClaimType",
        subClaimType: "SubClaimType",
        businessArea: "BusiArea",
        invoicingLocation: "InvoiceLoc",
        docDateFrom: "DueDateFrom",
        docDateTo: "DueDateTo",
    }),
    DATE_FIELDS: Object.freeze(["docDateFrom", "docDateTo"]),
});

const CLAIM_SEARCH_REQUIRED_FIELDS = Object.freeze({
    customer: "Customer",
    claimType: "Claim type",
    subClaimType: "Sub claim type",
    businessArea: "Business area",
    docDateFrom: "Doc date from",
    docDateTo: "Doc date to",
});

const CLAIM_DEFAULTS = Object.freeze({
    NUMBER_PREFIX: "CLM",
    NUMBER_LENGTH: 6,
    STATUS: "Pending",
    MAX_DOCUMENTS: 3,
});

const CLAIM_REQUIRED_FIELDS = Object.freeze({
    customer: "Customer",
    claimType: "Claim type",
    subClaimType: "Sub claim type",
    businessArea: "Business area",
});

const CLAIM_ERRORS = Object.freeze({
    CLAIMS_LOCKED: (until) => ({
        code: "CLAIM_SUBMISSION_LOCKED",
        message: `Claim submission is locked until ${until}`,
        status: 423,
    }),
    FIELD_REQUIRED: (label) => ({
        code: "CLAIM_FIELD_REQUIRED",
        message: `${label} is required`,
        status: 400,
    }),
    INVALID_SUB_CLAIM_TYPE: (subClaimType, claimType) => ({
        code: "CLAIM_INVALID_SUB_CLAIM_TYPE",
        message: `Sub claim type '${subClaimType}' is not valid for claim type '${claimType}'`,
        status: 400,
    }),
    ERP_SEARCH_FAILED: {
        code: "CLAIM_ERP_SEARCH_FAILED",
        message: "Unable to fetch claim invoices from ERP",
        status: 502,
    },
    INVALID_DATE_RANGE: {
        code: "CLAIM_INVALID_DATE_RANGE",
        message: "Doc date from cannot be after doc date to",
        status: 400,
    },
    NEGATIVE_AMOUNT: (field) => ({
        code: "CLAIM_NEGATIVE_AMOUNT",
        message: `${field} cannot be negative`,
        status: 400,
    }),
    ITEMS_REQUIRED: {
        code: "CLAIM_ITEMS_REQUIRED",
        message: "Select at least one invoice item",
        status: 400,
    },
    ITEM_INVOICE_NO_REQUIRED: (line) => ({
        code: "CLAIM_ITEM_INVOICE_NO_REQUIRED",
        message: `Item ${line}: invoice number is required`,
        status: 400,
    }),
    ITEM_NO_REQUIRED: (line) => ({
        code: "CLAIM_ITEM_NO_REQUIRED",
        message: `Item ${line}: item number is required`,
        status: 400,
    }),
    ITEM_CLAIM_VALUE_INVALID: (line) => ({
        code: "CLAIM_ITEM_CLAIM_VALUE_INVALID",
        message: `Item ${line}: claim value must be greater than 0`,
        status: 400,
    }),
    ITEM_NEGATIVE_VALUE: (line, field) => ({
        code: "CLAIM_ITEM_NEGATIVE_VALUE",
        message: `Item ${line}: ${field} cannot be negative`,
        status: 400,
    }),
    ITEM_DUPLICATE: (invoiceNo, itemNo) => ({
        code: "CLAIM_ITEM_DUPLICATE",
        message: `Invoice ${invoiceNo} item ${itemNo} is selected more than once`,
        status: 400,
    }),
    CLAIM_ID_REQUIRED: {
        code: "CLAIM_ID_REQUIRED",
        message: "claim_ID is required",
        status: 400,
    },
    CLAIM_NOT_FOUND: (claimID) => ({
        code: "CLAIM_NOT_FOUND",
        message: `Claim ${claimID} not found`,
        status: 404,
    }),
    MAX_DOCUMENTS_EXCEEDED: (max) => ({
        code: "CLAIM_MAX_DOCUMENTS_EXCEEDED",
        message: `A claim can have at most ${max} attachments`,
        status: 400,
    }),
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
    ENTITIES,
    SERVICES,
    ERP_CLAIM_SCREEN,
    CLAIM_SEARCH_REQUIRED_FIELDS,
    CLAIM_DEFAULTS,
    CLAIM_REQUIRED_FIELDS,
    CLAIM_ERRORS,
    LOG_CATEGORY,
    LOG_MESSAGES,
    ERRORS,
    FILTERS,
    FIELDS,
    RESPONSE_DEFAULTS,
});
