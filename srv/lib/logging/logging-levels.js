
"use strict";

const LOG_LEVELS = Object.freeze([
  "error",
  "warn",
  "info",
  "debug",
  "trace"
]);

const LOG_PRIORITY = Object.freeze({
  error: 0,
  warn: 1,
  info: 2,
  debug: 3,
  trace: 4
});

function normalizeLevel(level) {
  const normalized = String(level || "").toLowerCase();

  if (!LOG_LEVELS.includes(normalized)) {
    throw new Error(`Unsupported logging level: ${level}`);
  }

  return normalized;
}

module.exports = {
  LOG_LEVELS,
  LOG_PRIORITY,
  normalizeLevel
};
