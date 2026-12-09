
"use strict";

const SENSITIVE_FIELDS = [
  "password",
  "token",
  "authorization",
  "secret",
  "clientsecret",
  "cookie",
  "mobilenumber",
  "accountnumber",
  "bankaccount",
  "accesskey"
];

function isSensitive(key) {
  const normalized = String(key)
    .toLowerCase()
    .replace(/[_-]/g, "");

  return SENSITIVE_FIELDS.some(field =>
    normalized.includes(field)
  );
}

function sanitize(value) {

  if (value === null || value === undefined) {
    return value;
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      stack: process.env.NODE_ENV === "development"
        ? value.stack
        : undefined
    };
  }

  if (Array.isArray(value)) {
    return value.map(item => sanitize(item));
  }

  if (typeof value === "object") {
    const result = {};

    for (const [key, item] of Object.entries(value)) {
      result[key] = isSensitive(key)
        ? "[REDACTED]"
        : sanitize(item);
    }

    return result;
  }

  return value;
}

module.exports = { sanitize };
