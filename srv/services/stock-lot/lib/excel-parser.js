const XLSX = require("xlsx");

function clean(value) {
  if (value === null || value === undefined) {
    return null;
  }

  const result = String(value).trim();

  return result === "" ? null : result;
}

function normalizeExcelData(value) {
  return string(value ?? "")
    .trim()
    .toUpperCase();
}

function getHeaderIndex(headers, aliases) {
  const normalizedHeaders = headers.map((h) =>
    normalize(h).replace(/[^A-Z0-9]/g, ""),
  );

  return normalizedHeaders.findIndex((header) =>
    aliases.some(
      (alias) => header === normalize(alias).replace(/[^A-Z0-9]/g, ""),
    ),
  );
}

function getValue(row, headers, aliases) {
  const index = getHeaderIndex(headers, aliases);

  return index < 0 ? null : clean(row[index]);
}

function getDecimal(value) {
  if (value === null) {
    return null;
  }

  const number = Number(String(value).replace(/,/g, ""));

  return Number.isFinite(number) ? number : NaN;
}
function validateHeaders(headers) {
  const requiredHeaders = {
    sloc: ["SLOC"],
    orderId: ["Order ID"],
    item: ["Item"],
    age: ["AGE"],
  };

  const missing = [];

  for (const [field, aliases] of Object.entries(requiredHeaders)) {
    if (getHeaderIndex(headers, aliases) === -1) {
      missing.push(field);
    }
  }

  if (missing.length > 0) {
    throw new Error(`Missing required Excel columns: ${missing.join(", ")}`);
  }
}

function parseExcel(workbook) {
  const sheet = workbook.Sheets[workbook.SheetNames[0]];

  const data = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    raw: false,
    defval: "",
    blankrows: false,
  });

  if (data.length < 2) {
    throw new Error("Excel file contains no data rows");
  }

  const headers = data[0].map((value) => String(value).trim());
  validateHeaders(headers);

  const rows = data.slice(1).map((row, index) => {
    return {
      excelRow: index + 2,

      // Header-based mapping

      sloc: getValue(row, headers, ["SLOC","LOC"]),

      orderId: getValue(row, headers, ["Order ID"]),

      age: getValue(row, headers, ["AGE"]),

      item: getValue(row, headers, ["Item"]),

      machine: getValue(row, headers, ["M/C", "PAPER MACHINE"]),

      category: getValue(row, headers, ["Category", "CATGRY","CAT"]),

      materialNo: getValue(row, headers, ["Material", "MAT NO","GRADE"]),

      type_code: getValue(row, headers, ["TYPE_CODE"]),

      packing: getValue(row, headers, ["Packing", "Packing Type"]),

      gsm: getDecimal(getValue(row, headers, ["GSM"])),

      width: getDecimal(getValue(row, headers, ["Width"])),

      length: getDecimal(getValue(row, headers, ["Length"])),

      roll_od: getDecimal(getValue(row, headers, ["Roll OD", "OD"])),

      coreType: getValue(row, headers, ["Core Type", "Core"]),

      rollsPerPack: getDecimal(
        getValue(row, headers, ["Rolls Per Pack", "Rolls Per Pack"]),
      ),

      net_wt: getDecimal(getValue(row, headers, ["Net Weight", "Net Wt"])),

      prod_code: getValue(row, headers, ["Product Code", "Prod Code"]),

      sales_office: getValue(row, headers, ["Sales Office"]),

      stockType: getValue(row, headers, ["TYPE CODE", "StockType"]),

      aval_qty: getDecimal(
        getValue(row, headers, ["Available Qty", "Aval Qty"]),
      ),

      grood_wt: getDecimal(
        getValue(row, headers, ["Gross Weight", "Gross Wt"]),
      ),

      sto_no: getValue(row, headers, ["STO No"]),

      customerCode: getValue(row, headers, ["Customer Code", "Customer"]),

      customerName: getValue(row, headers, ["Customer Name"]),

      plant: getValue(row, headers, ["Plant", "WERKS"]),

      description: getValue(row, headers, ["Description", "DESC","DESCT"]),
    };
  });

  return rows;
}

module.exports = {
  parseExcel,
};
