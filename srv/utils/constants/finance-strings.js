
"use strict";

const EVENTS = Object.freeze({
    GET_PAYMENTS: "getPayments",
    GET_PAYMENT: "getPayment",
    SEARCH_CLAIM_INVOICES: "searchClaimInvoices",
    SUBMIT_CLAIM: "submitClaim",
    SEARCH_OPEN_ITEMS: "searchOpenItems",
    SUBMIT_PAYMENT: "submitPayment",
});

const ENTITIES = Object.freeze({
    CLAIMS: "itc.finance.Claims",
    SUB_CLAIM_TYPES: "itc.finance.SubClaimTypes",
    CLAIM_DOCUMENTS: "itc.finance.ClaimDocuments",
    CLAIM_DOCUMENTS_PROJECTION: "ClaimDocuments",
    PAYMENTS: "itc.finance.Payments",
    PAYMENT_TYPES: "itc.finance.PaymentTypes",
    PAYMENT_DOCUMENTS: "itc.finance.PaymentDocuments",
    PAYMENT_DOCUMENTS_PROJECTION: "PaymentDocuments",
});

const SERVICES = Object.freeze({
    PORTAL_LOCK: "PortalLockService",
    ERP: "ZDEALER_PORTAL_SRV",
    DEALER_PORTAL: "zdealerportalService",
});

const SCOPES = Object.freeze({
    ALL_CUSTOMERS: "Finance.AllCustomers",
});

const CUSTOMER_ERRORS = Object.freeze({
    NOT_RESOLVED: {
        code: "FINANCE_CUSTOMER_NOT_RESOLVED",
        message: "No customer is linked to the logged-in user",
        status: 403,
    },
    MISMATCH: {
        code: "FINANCE_CUSTOMER_MISMATCH",
        message: "You can only use your own customer account",
        status: 403,
    },
    DOCUMENT_NOT_FOUND: {
        code: "FINANCE_DOCUMENT_NOT_FOUND",
        message: "Attachment not found",
        status: 404,
    },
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

const ERP_CLAIM_SUBMIT = Object.freeze({
    PATH: "ClaimSubmithdrSet",
    ITEMS: "toclaimsubmit",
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
    STATUS: "Pending",
    MAX_DOCUMENTS: 3,
    MAX_DOCUMENT_SIZE: 10 * 1024 * 1024,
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
    ERP_SUBMIT_FAILED: {
        code: "CLAIM_ERP_SUBMIT_FAILED",
        message: "Unable to submit the claim to ERP",
        status: 502,
    },
    ERP_SUBMIT_REJECTED: (reason) => ({
        code: "CLAIM_ERP_SUBMIT_REJECTED",
        message: `ERP rejected the claim: ${reason}`,
        status: 422,
    }),
    ERP_CLAIM_NUMBER_MISSING: "ERP accepted the claim but returned no claim number",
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
    DOCUMENT_NOT_FOUND: {
        code: "CLAIM_DOCUMENT_NOT_FOUND",
        message: "Attachment not found",
        status: 404,
    },
    DOCUMENT_FILE_NAME_REQUIRED: (line) => ({
        code: "CLAIM_DOCUMENT_FILE_NAME_REQUIRED",
        message: `Attachment ${line}: file name is required`,
        status: 400,
    }),
    DOCUMENT_CONTENT_INVALID: (line) => ({
        code: "CLAIM_DOCUMENT_CONTENT_INVALID",
        message: `Attachment ${line}: content must be a non-empty Base64 file`,
        status: 400,
    }),
    DOCUMENT_EMPTY: {
        code: "CLAIM_DOCUMENT_EMPTY",
        message: "The attachment is empty",
        status: 400,
    },
    DOCUMENT_TOO_LARGE: (maxBytes) => ({
        code: "CLAIM_DOCUMENT_TOO_LARGE",
        message: `An attachment can be at most ${maxBytes / (1024 * 1024)} MB`,
        status: 413,
    }),
    DMS_UPLOAD_FAILED: {
        code: "CLAIM_DMS_UPLOAD_FAILED",
        message: "Unable to save the attachment to SAP DMS",
        status: 502,
    },
});

const PAYMENT_DEFAULTS = Object.freeze({
    NUMBER_PREFIX: "PAY",
    NUMBER_LENGTH: 6,
    MAX_DOCUMENTS: 3,
    INSTRUMENT_TYPES: Object.freeze(["RTGS", "NEFT", "UPI", "Cheque", "Demand Draft", "Bank Transfer", "Adjustment"]),
});

const PAYMENT_REQUIRED_FIELDS = Object.freeze({
    customer: "Customer",
    paymentType: "Payment type",
    instrumentType: "Instrument type",
    instrumentNumber: "Instrument number",
    draweeBank: "Drawee bank",
    paymentDate: "Payment date",
});

const PAYMENT_SEARCH_REQUIRED_FIELDS = Object.freeze({
    customer: "Customer",
    paymentType: "Payment type",
});

const PAYMENT_ERRORS = Object.freeze({
    FIELD_REQUIRED: (label) => ({
        code: "PAYMENT_FIELD_REQUIRED",
        message: `${label} is required`,
        status: 400,
    }),
    INVALID_PAYMENT_TYPE: (code) => ({
        code: "PAYMENT_INVALID_PAYMENT_TYPE",
        message: `Invalid payment type '${code}'`,
        status: 400,
    }),
    INVALID_INSTRUMENT_TYPE: (type) => ({
        code: "PAYMENT_INVALID_INSTRUMENT_TYPE",
        message: `Invalid instrument type '${type}'`,
        status: 400,
    }),
    INSTRUMENT_AMOUNT_INVALID: {
        code: "PAYMENT_INSTRUMENT_AMOUNT_INVALID",
        message: "Instrument amount must be greater than 0",
        status: 400,
    },
    NEGATIVE_AMOUNT: (field) => ({
        code: "PAYMENT_NEGATIVE_AMOUNT",
        message: `${field} cannot be negative`,
        status: 400,
    }),
    ITEMS_REQUIRED: {
        code: "PAYMENT_ITEMS_REQUIRED",
        message: "Select at least one open item",
        status: 400,
    },
    ITEM_DOC_NO_REQUIRED: (line) => ({
        code: "PAYMENT_ITEM_DOC_NO_REQUIRED",
        message: `Item ${line}: document number is required`,
        status: 400,
    }),
    ITEM_BALANCE_INVALID: (line) => ({
        code: "PAYMENT_ITEM_BALANCE_INVALID",
        message: `Item ${line}: balance amount must be greater than 0`,
        status: 400,
    }),
    ITEM_NEGATIVE_VALUE: (line, field) => ({
        code: "PAYMENT_ITEM_NEGATIVE_VALUE",
        message: `Item ${line}: ${field} cannot be negative`,
        status: 400,
    }),
    ITEM_BALANCE_EXCEEDS_DOC: (line) => ({
        code: "PAYMENT_ITEM_BALANCE_EXCEEDS_DOC",
        message: `Item ${line}: balance amount cannot be more than the document amount`,
        status: 400,
    }),
    ITEM_TDS_EXCEEDS_BALANCE: (line) => ({
        code: "PAYMENT_ITEM_TDS_EXCEEDS_BALANCE",
        message: `Item ${line}: TDS amount cannot be more than the balance amount`,
        status: 400,
    }),
    ITEM_DUPLICATE: (docNo) => ({
        code: "PAYMENT_ITEM_DUPLICATE",
        message: `Document ${docNo} is selected more than once`,
        status: 400,
    }),
    LATE_REASON_REQUIRED: {
        code: "PAYMENT_LATE_REASON_REQUIRED",
        message: "Reason for payment after due date is required for overdue items",
        status: 400,
    },
    PAYMENT_ID_REQUIRED: {
        code: "PAYMENT_ID_REQUIRED",
        message: "payment_ID is required",
        status: 400,
    },
    PAYMENT_NOT_FOUND: (paymentID) => ({
        code: "PAYMENT_NOT_FOUND",
        message: `Payment ${paymentID} not found`,
        status: 404,
    }),
    MAX_DOCUMENTS_EXCEEDED: (max) => ({
        code: "PAYMENT_MAX_DOCUMENTS_EXCEEDED",
        message: `A payment can have at most ${max} attachments`,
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
    SCOPES,
    CUSTOMER_ERRORS,
    ERP_CLAIM_SCREEN,
    ERP_CLAIM_SUBMIT,
    CLAIM_SEARCH_REQUIRED_FIELDS,
    CLAIM_DEFAULTS,
    CLAIM_REQUIRED_FIELDS,
    CLAIM_ERRORS,
    PAYMENT_DEFAULTS,
    PAYMENT_REQUIRED_FIELDS,
    PAYMENT_SEARCH_REQUIRED_FIELDS,
    PAYMENT_ERRORS,
    LOG_CATEGORY,
    LOG_MESSAGES,
    ERRORS,
    FILTERS,
    FIELDS,
    RESPONSE_DEFAULTS,
});
