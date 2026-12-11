const STRING = require("../../../utils/constants/stocklot-strings");

function normalize(value) {
  return String(value ?? "")
    .trim()
    .toUpperCase();
}

function getDuplicateKey(row) {
  const keyParts = [row.orderId, row.item, row.age, row.sloc].map(normalize);

  if (keyParts.some((value) => !value)) {
    return null;
  }

  return JSON.stringify(keyParts);
}

function validateDuplicates(rows, existingRows = []) {
  const existingKeys = new Set(
    existingRows.map(getDuplicateKey).filter((key) => key !== null),
  );
  const seen = new Set();
  const duplicates = [];

  for (const row of rows) {
    const key = getDuplicateKey(row);
    if (key === null) {
      continue;
    }

    if (existingKeys.has(key) || seen.has(key)) {
      duplicates.push({
        excelRow: row.excelRow,
        fieldName: "orderId,item,age,sloc",
        errorCode: "DUPLICATE_STOCK_LOT",
        message: STRING.ERRORS.DUPLICATE_STOCK_LOT,
        sourceValue: key,
      });
    }

    seen.add(key);
  }

  return duplicates;
}

module.exports = {
  validateDuplicates,
};