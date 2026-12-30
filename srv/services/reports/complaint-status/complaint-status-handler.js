"use strict";

const cds = require("@sap/cds");
const { getOwnCustomerId } = require("../../finance/common/customer-access");
const { reject } = require("../../finance/common/errors");
const { getLogger } = require("../../../lib/logging/logger");
const STRINGS = require("../../../utils/constants/reports-strings");

const { SELECT } = cds.ql;
const { ERP_COMPLAINT_STATUS, COMPLAINT_ERRORS } = STRINGS;

const reportsLogger = getLogger(STRINGS.LOG_MODULES.REPORTS);

const text = (value) => String(value ?? "").trim();

const sameNumber = (left, right) =>
    text(left).replace(/^0+/, "") === text(right).replace(/^0+/, "");

const toRow = (row) => ({
    customer: text(row.Customer_Id),
    complaintNo: text(row.Complaint_no),
});

const resolveCustomer = async (req) => {
    const requested = text(req.data.customer);
    const own = await getOwnCustomerId(req);
    if (!own) return requested || reject(req, COMPLAINT_ERRORS.CUSTOMER_REQUIRED, "customer");
    if (requested && !sameNumber(requested, own)) {
        return reject(req, COMPLAINT_ERRORS.CUSTOMER_MISMATCH, "customer");
    }
    return own;
};

const fetchFromErp = async (customer, complaintNo) => {
    const erp = await cds.connect.to(STRINGS.SERVICES.ERP);
    const filter = { Customer_Id: customer };
    if (complaintNo) filter.Complaint_no = complaintNo;
    return erp.run(SELECT.from(ERP_COMPLAINT_STATUS.ENTITY).where(filter));
};

const getComplaintStatuses = async (req) => {
    const customer = await resolveCustomer(req);
    const complaintNo = text(req.data.complaintNo);

    let rows;
    try {
        rows = await fetchFromErp(customer, complaintNo);
    } catch (error) {
        reportsLogger.error(STRINGS.LOG_MESSAGES.COMPLAINT_FETCH_FAILED, {
            operation: req.event,
            reason: error.message,
            status: error.reason?.status ?? error.statusCode ?? null,
        });
        return reject(req, COMPLAINT_ERRORS.ERP_UNAVAILABLE);
    }

    return rows
        .filter((row) => sameNumber(row.Customer_Id, customer))
        .filter((row) => !complaintNo || sameNumber(row.Complaint_no, complaintNo))
        .map(toRow);
};

const register = (srv) => {
    srv.on(STRINGS.EVENTS.GET_COMPLAINT_STATUSES, getComplaintStatuses);
};

module.exports = { register };
