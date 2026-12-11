"use strict";

const cds = require("@sap/cds");
const { getLogger } = require("./lib/logging/logger");

const log = getLogger("LoggingTestService");

module.exports = cds.service.impl(function () {

    this.on("testLogging", async (req) => {

        log.info("Logging test started");

        log.debug("Request details", {
            user: req.user.id
        });

        log.trace("Trace test");

        log.info("Logging test completed");

        return "Success";
    });

});