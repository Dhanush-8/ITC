const STRING = require("../../../utils/constants/stocklot-strings");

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

function validateStockRows(rows, selectedStockType, stockTypeRecord) {
  const errors = [];

  const stockType = normalizeStockType(selectedStockType);

  if (!stockTypeRecord || stockTypeRecord.code !== stockType) {
    return [
      {
        excelRow: 0,
        fieldName: "stockType",
        errorCode: "INVALID_STOCK_TYPE",
        message: STRING.ERRORS.INVALID_STOCK_TYPE,
        sourceValue:
          selectedStockType == null ? null : String(selectedStockType),
      },
    ];
  }

  const stockClass = stockTypeRecord.stockClass;

  for (const row of rows) {
    row.stockType = stockType;
    row.stockClass = stockClass;

    if (!row.orderId) {
      errors.push(
        makeError(row, "orderId", STRING.ERRORS.ORDER_ID_REQUIRED),
      );
    }

    if (!row.item) {
      errors.push(makeError(row, "item", STRING.ERRORS.ITEM_REQUIRED));
    }

    if (!row.age) {
      errors.push(makeError(row, "age", STRING.ERRORS.AGE_REQUIRED));
    }

    if (!row.sloc) {
      errors.push(makeError(row, "sloc", STRING.ERRORS.SLOC_REQUIRED));
    }

    if (!row.materialNo) {
      errors.push(
        makeError(row, "materialNo", STRING.ERRORS.MATERIAL_REQUIRED),
      );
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
        errors.push(
          makeError(
            row,
            field,
            STRING.ERRORS.FIELD_MUST_BE_NUMERIC.replace("{field}", label),
          ),
        );
      } else if (
        row[field] !== null &&
        row[field] !== undefined &&
        row[field] <= 0
      ) {
        errors.push(
          makeError(
            row,
            field,
            STRING.ERRORS.FIELD_MUST_BE_POSITIVE.replace("{field}", label),
          ),
        );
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
        makeError(
          row,
          field,
          STRING.ERRORS.FIELD_REQUIRED_FOR_MATERIAL.replace(
            "{field}",
            label,
          ),
        ),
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
