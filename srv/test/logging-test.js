
"use strict";

const { getLogger } = require("../lib/logging/logger");

const loggingConfig = require("../lib/logging/logging-config");

const log = getLogger("DealerService");

console.log("\n========== DEFAULT INFO LEVEL ==========\n");

log.error("Error message");
log.warn("Warning message");
log.info("Information message");
log.debug("Debug message");
log.trace("Trace message");

console.log("\n========== CHANGE TO DEBUG ==========\n");

loggingConfig.setModuleLevel("DealerService", "debug");

log.error("Error message");
log.warn("Warning message");
log.info("Information message");
log.debug("Debug message");
log.trace("Trace message");

console.log("\n========== CHANGE TO TRACE ==========\n");

loggingConfig.setModuleLevel("DealerService", "trace");

log.trace("Trace message enabled");

console.log("\n========== RESET MODULE ==========\n");

loggingConfig.resetModuleLevel("DealerService");

log.debug("Debug message after reset");
log.info("Information message after reset");

console.log("\n========== TEST COMPLETED ==========\n");
