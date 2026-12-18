const STRING = require("../utils/constants/stocklot-strings");

function formatMessage(template, values) {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ""));
}

function getErrorDetails(error) {
  if (
    typeof error?.details !== "string" &&
    error?.details &&
    typeof error.details[Symbol.iterator] === "function"
  ) {
    return Array.from(error.details);
  }

  if (String(error?.code ?? "").startsWith("ASSERT_")) {
    return [error];
  }

  return [];
}

function getHttpStatus(error, details) {
  const status = Number(error?.status ?? error?.statusCode);
  if (Number.isInteger(status) && status >= 400 && status <= 599) {
    return status;
  }

  const numericCode = Number(error?.code);
  if (Number.isInteger(numericCode) && numericCode >= 400 && numericCode <= 599) {
    return numericCode;
  }

  if (error?.code === "MULTIPLE_ERRORS" || details.length > 0) {
    return 400;
  }

  return 500;
}

function describeValue(value) {
  if (typeof value === "string") {
    return JSON.stringify(value);
  }
  if (value === undefined) {
    return "undefined";
  }
  if (value === null) {
    return "null";
  }
  if (typeof value === "object") {
    return "[object value]";
  }

  return String(value);
}

function formatDetail(detail = {}) {
  const field = detail.target || "request";
  const code = detail.code || "VALIDATION_ERROR";
  let message = detail.message;

  if (!message || message === code) {
    if (code === "ASSERT_DATA_TYPE") {
      const received = describeValue(detail.args?.[0]);
      const expected = detail.args?.[1] || "the expected data type";
      message = formatMessage(STRING.ERRORS.FIELD_RECEIVED_EXPECTED, {
        field,
        received,
        expected,
      });
      if (expected === "Timestamp") {
        message += STRING.ERRORS.TIMESTAMP_FORMAT_HINT;
      }
    } else if (code === "ASSERT_NOT_NULL") {
      message = formatMessage(STRING.ERRORS.FIELD_REQUIRED, { field });
    } else if (code === "ASSERT_ENUM") {
      message = formatMessage(STRING.ERRORS.FIELD_UNSUPPORTED_VALUE, {
        field,
      });
    } else if (code === "ASSERT_RANGE") {
      message = formatMessage(STRING.ERRORS.FIELD_OUTSIDE_RANGE, { field });
    } else if (code === "ASSERT_FORMAT") {
      message = formatMessage(STRING.ERRORS.FIELD_INVALID_FORMAT, { field });
    } else {
      message = formatMessage(STRING.ERRORS.FIELD_VALIDATION_FAILED, {
        field,
        code,
      });
    }
  }

  return { field, code, message };
}

function formatStockLotError(error) {
  const details = getErrorDetails(error);
  const status = getHttpStatus(error, details);
  const aggregateValidationError = error?.code === "MULTIPLE_ERRORS";

  return {
    status,
    body: {
      error: aggregateValidationError
        ? STRING.ERRORS.REQUEST_VALIDATION_FAILED
        : error?.message || STRING.ERRORS.REQUEST_FAILED,
      code: aggregateValidationError
        ? "INVALID_REQUEST"
        : error?.code || (status < 500 ? "INVALID_REQUEST" : "STOCK_LOT_ERROR"),
      ...(details.length > 0
        ? { details: details.map((detail) => formatDetail(detail || {})) }
        : {}),
    },
  };
}

module.exports = {
  formatStockLotError,
};
