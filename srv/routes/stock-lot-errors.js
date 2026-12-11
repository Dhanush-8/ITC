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
      message = `${field} received ${received}; expected ${expected}`;
      if (expected === "Timestamp") {
        message +=
          " in ISO 8601 format (for example 2026-12-09T00:00:00.000Z)";
      }
    } else if (code === "ASSERT_NOT_NULL") {
      message = `${field} is required`;
    } else if (code === "ASSERT_ENUM") {
      message = `${field} has an unsupported value`;
    } else if (code === "ASSERT_RANGE") {
      message = `${field} is outside the allowed range`;
    } else if (code === "ASSERT_FORMAT") {
      message = `${field} has an invalid format`;
    } else {
      message = `${field} failed validation (${code})`;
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
        ? "Request validation failed"
        : error?.message || "Stock-lot request failed",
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
