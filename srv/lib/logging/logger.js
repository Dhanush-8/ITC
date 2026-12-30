
"use strict";

const cds = require("@sap/cds");

const loggingConfig = require("./logging-config");
const { sanitize } = require("./log-sanitizer");

const loggerCache = new Map();

function getLogger(moduleName) {

  if (!moduleName) {
    throw new Error("Logger module name is required");
  }

  if (loggerCache.has(moduleName)) {
    return loggerCache.get(moduleName);
  }

  const base = cds.log(moduleName, {
    level: "trace"
  });

  function write(level, msg, ctx) {

    // Runtime filtering
    if (!loggingConfig.isEnabled(moduleName, level)) {
      return;
    }

    const payload = sanitize({
      timestamp: new Date().toISOString(),
      level,
      module: moduleName,
      correlationId: cds.context?.id || null,
      message: msg,
      ...(ctx ? { context: ctx } : {})
    });

    const output = JSON.stringify(payload);

    if (level === "trace") {
        base.debug(output);
    } else {
        base[level](output);
    }
  }

  const logger = Object.freeze({
    error: (msg, ctx) => write("error", msg, ctx),
    warn: (msg, ctx) => write("warn", msg, ctx),
    info: (msg, ctx) => write("info", msg, ctx),
    debug: (msg, ctx) => write("debug", msg, ctx),
    trace: (msg, ctx) => write("trace", msg, ctx)
  });

  loggerCache.set(moduleName, logger);

  return logger;
}

module.exports = { getLogger };
