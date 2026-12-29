"use strict";

const cds = require("@sap/cds");
const complaintStatus = require("./complaint-status/complaint-status-handler");

module.exports = class ReportsService extends cds.ApplicationService {
    async init() {
        complaintStatus.register(this);

        return super.init();
    }
};
