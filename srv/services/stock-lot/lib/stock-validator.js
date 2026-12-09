const STOCK_CLASS_MAP = {
  RB_ZOPN: "P",
  RB_ZPRO: "O",
  RB_ZPUC: "U",
  RB_ZSLO: "S",
};

const SHORT_STOCK_TYPE_ALIASES = {
  ZOPN: "RB_ZOPN",
  ZPRO: "RB_ZPRO",
  ZPUC: "RB_ZPUC",
  ZSLO: "RB_ZSLO",
};

function normalizeStockType(value) {
  const normalized = String(value ?? "")
    .trim()
    .toUpperCase();
  return SHORT_STOCK_TYPE_ALIASES[normalized] || normalized;
}

function validateStockRows(rows, selectedStockType) {
  const errors = [];

  const stockType = normalizeStockType(selectedStockType);
  const stockClass = STOCK_CLASS_MAP[stockType];

  if (!stockClass) {
    return [
      {
        excelRow: 0,
        fieldName: "stockType",
        errorCode: "INVALID_STOCK_TYPE",
        message: "Please select a valid stock type",
      },
    ];
  }

  for (const row of rows) {
    row.stockType = stockType;
    row.stockClass = stockClass;

    if (!row.orderId) {
      errors.push(makeError(row, "orderId", "order id is mandatory"));
    }

    if (!row.item) {
      errors.push(makeError(row, "item", "item is mandatory"));
    }

    if (!row.age) {
      errors.push(makeError(row, "age", "AGE is mandatory"));
    }

    if (!row.sloc) {
      errors.push(makeError(row, "sloc", "SLOC is mandatory"));
    }

    if (!row.materialNo) {
      errors.push(makeError(row, "materialNo", "Material is mandatory"));
    }

    if (["U", "S"].includes(stockClass)) {
      const material = String(row.materialNo ?? "")
        .trim()
        .toUpperCase();

      if (material.startsWith("R")) {
        requireFields(
          row,
          [
            ["packing", "Packing"],
            ["machine", "Machine"],
            ["width", "Width"],
            ["roll_od", "Roll OD"],
            ["coreType", "Core"],
            ["rollsPerPack", "Rolls Per Pack"],
          ],
          errors,
        );
      } else if (material.startsWith("S")) {
        requireFields(
          row,
          [
            ["packing", "Packing"],
            ["machine", "Machine"],
            ["width", "Width"],
            ["length", "Length"],
          ],
          errors,
        );
      }
    }

    const numericFields = [
      ["gsm", "GSM"],
      ["width", "Width"],
      ["length", "Length"],
      ["roll_od", "Roll OD"],
      ["rollsPerPack", "Rolls Per Pack"],
      ["net_wt", "Net Weight"],
      ["aval_qty", "Available Quantity"],
      ["grood_wt", "Gross Weight"],
    ];

    for (const [field, label] of numericFields) {
      if (Number.isNaN(row[field])) {
        errors.push(makeError(row, field, `${label} must be numeric`));
      }
    }
  }

  return errors;
}

function requireFields(row, fields, errors) {
  for (const [field, label] of fields) {
    const value = row[field];

    if (
      value === null ||
      value === undefined ||
      value === "" ||
      Number.isNaN(value)
    ) {
      errors.push(
        makeError(row, field, `${label} is mandatory for this material`),
      );
    }
  }
}

function makeError(row, fieldName, message) {
  return {
    excelRow: row.excelRow,
    fieldName,
    errorCode: "STOCK_VALIDATION_ERROR",
    message,
    sourceValue: row[fieldName] == null ? null : String(row[fieldName]),
  };
}

module.exports = {
  validateStockRows,
  normalizeStockType,
};
