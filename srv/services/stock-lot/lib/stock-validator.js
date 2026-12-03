const STOCK_CLASS_MAP = {
  RB_ZOPN: "P",
  RB_ZPRO: "O",
  RB_ZPUC: "U",
  RB_ZSLO: "S",
};

function normalizeStockType(value) {
  const normalized = String(value ?? "")
    .trim()
    .toUpperCase();

  // Also accept the short CDS enum values
  const aliases = {
    ZOPN: "RB_ZOPN",
    ZPRO: "RB_ZPRO",
    ZPUC: "RB_ZPUC",
    ZSLO: "RB_ZSLO",
  };

  return aliases[normalized] || normalized;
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
    // Form value assigned to every row
    row.stockType = stockType;

    // Derived from selected form stock type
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

    if (!row.plant) {
      errors.push(makeError(row, "plant", "Plant is mandatory"));
    }

    // if (row.aval_qty === null || Number.isNaN(row.aval_qty)) {
    //     errors.push(makeError(row, "aval_qty", "Available quantity is mandatory and must be numeric"));
    // } else if (row.aval_qty <= 0) {
    //     errors.push(makeError(row, "aval_qty", "Available quantity must be greater than zero"));
    // }

    // Conditional mandatory fields for stock classes U and S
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

    // Validate numeric values where provided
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
