"use strict";

module.exports = Object.freeze({
    EVENTS: Object.freeze({
        GET_COMPLAINT_STATUSES: "getComplaintStatuses",
    }),

    SERVICES: Object.freeze({
        ERP: "ZDEALER_PORTAL_SRV",
    }),

    ERP_COMPLAINT_STATUS: Object.freeze({
        ENTITY: "ZDEALER_PORTAL_SRV.Comp_statusSet",
    }),

    COMPLAINT_ERRORS: Object.freeze({
        CUSTOMER_REQUIRED: Object.freeze({
            code: "COMPLAINT_CUSTOMER_REQUIRED",
            message: "Customer is required",
            status: 400,
        }),
        CUSTOMER_MISMATCH: Object.freeze({
            code: "COMPLAINT_CUSTOMER_MISMATCH",
            message: "You can only view your own complaints",
            status: 403,
        }),
        ERP_UNAVAILABLE: Object.freeze({
            code: "COMPLAINT_ERP_UNAVAILABLE",
            message: "Unable to fetch complaint status from ERP",
            status: 502,
        }),
    }),

    LOG_MODULES: Object.freeze({
        REPORTS: "Reports",
    }),

    LOG_MESSAGES: Object.freeze({
        COMPLAINT_FETCH_FAILED: "Complaint status fetch from ERP failed",
    }),
});
