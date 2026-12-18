const XLSX = require("xlsx");
const STRING = require("../../../utils/constants/stocklot-strings");

const REQUIRED_COLUMNS = {
  sloc: ["SLOC"],
  orderId: ["Order ID"],
  item: ["Item"],
  age: ["AGE"],
};

const COLUMN_ALIASES = {
  sloc: ["SLOC", "LOC"],
  orderId: ["Order ID"],
  age: ["AGE"],
  item: ["Item"],
  machine: ["M/C", "PAPER MACHINE"],
  category: ["Category", "CATGRY", "CAT"],
  materialNo: ["Material", "MAT NO", "GRADE"],
  type_code: ["TYPE_CODE", "TYPE CODE"],
  packing: ["Packing", "Packing Type"],
  gsm: ["GSM"],
  width: ["Width"],
  length: ["Length"],
  roll_od: ["Roll OD", "ROOL_OD", "OD"],
  coreType: ["Core Type", "Core"],
  rollsPerPack: ["Rolls Per Pack", "Rolls Per ID"],
  net_wt: ["Net Weight", "Net Wt"],
  prod_code: ["Product Code", "Prod Code"],
  sales_office: ["Sales Office"],
  stockType: ["StockType"],
  aval_qty: ["Available Qty", "Aval Qty"],
  grood_wt: ["Gross Weight", "Gross Wt"],
  sto_no: ["STO No"],
  customerCode: ["Customer Code", "Customer"],
  customerName: ["Customer Name"],
  description: ["Description", "DESC", "DESCT"],
};

const ALLOWED_HEADER_FIELDS = [
  "sloc",
  "orderId",
  "age",
  "item",
  "machine",
  "category",
  "materialNo",
  "packing",
  "gsm",
  "width",
  "length",
  "roll_od",
  "coreType",
  "rollsPerPack",
  "net_wt",
  "prod_code",
  "sales_office",
  "type_code",
  "description",
  "aval_qty",
  "grood_wt",
  "sto_no",
];
const ALLOWED_HEADERS = new Set([
  ...ALLOWED_HEADER_FIELDS.flatMap((field) => COLUMN_ALIASES[field]),
  "REJ_REASON",
  "NO_OF_BATCH",
].map(normalizeHeader));

const DECIMAL_FIELDS = new Set([
  "gsm",
  "width",
  "length",
  "roll_od",
  "rollsPerPack",
  "net_wt",
  "aval_qty",
  "grood_wt",
]);

function normalizeHeader(value) {
  return String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

function clean(value) {
  if (value === null || value === undefined) {
    return null;
  }

  const result = String(value).trim();
  return result || null;
}

function getDecimal(value) {
  if (value === null) {
    return null;
  }

  const number = Number(value.replace(/,/g, ""));
  return Number.isFinite(number) ? number : NaN;
}

function getHeaderIndexes(headers) {
  const normalizedHeaders = headers.map(normalizeHeader);
  return Object.fromEntries(
    Object.entries(COLUMN_ALIASES).map(([field, aliases]) => [
      field,
      normalizedHeaders.findIndex((header) =>
        aliases.some((alias) => header === normalizeHeader(alias)),
      ),
    ]),
  );
}

function validateHeaders(headers, headerIndexes) {
  const unexpected = headers.filter(
    (header) =>
      normalizeHeader(header) && !ALLOWED_HEADERS.has(normalizeHeader(header)),
  );

  if (unexpected.length > 0) {
    throw new Error(
      STRING.ERRORS.EXCEL_UNEXPECTED_COLUMNS.replace(
        "{columns}",
        unexpected.join(", "),
      ),
    );
  }

  const missing = Object.entries(REQUIRED_COLUMNS)
    .filter(([field]) => headerIndexes[field] === -1)
    .map(([field]) => field);

  if (missing.length > 0) {
    throw new Error(
      STRING.ERRORS.EXCEL_MISSING_COLUMNS.replace(
        "{columns}",
        missing.join(", "),
      ),
    );
  }
}

function getValue(row, headerIndexes, field) {
  const columnIndex = headerIndexes[field];
  return columnIndex < 0 ? null : clean(row[columnIndex]);
}

function parseExcel(workbook) {
  const sheetName = workbook.SheetNames?.[0];
  if (!sheetName) {
    throw new Error(STRING.ERRORS.EXCEL_NO_SHEETS);
  }

  const data = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], {
    header: 1,
    raw: false,
    defval: "",
    blankrows: false,
  });

  if (data.length < 2) {
    throw new Error(STRING.ERRORS.EXCEL_FILE_EMPTY);
  }

  const headers = data[0].map((value) => String(value ?? "").trim());
  const headerIndexes = getHeaderIndexes(headers);
  validateHeaders(headers, headerIndexes);

  return data.slice(1).map((row, index) => {
    const parsedRow = {
      excelRow: index + 2,
    };

    for (const [field] of Object.entries(COLUMN_ALIASES)) {
      const value = getValue(row, headerIndexes, field);
      parsedRow[field] = DECIMAL_FIELDS.has(field)
        ? getDecimal(value)
        : value;
    }

    return parsedRow;
  });
}

module.exports = {
  parseExcel,
};
