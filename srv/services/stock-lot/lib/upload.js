const cds = require("@sap/cds");
const { randomUUID } = require("node:crypto");
const c = require("./common");
const { validateAndReadExcel } = require("./file-validator");
const { parseExcel } = require("./excel-parser");
const { validateDuplicates } = require("./duplicate-validator");
const { validateERPOrders } = require("./erp-validator");
const { validateStockRows, normalizeStockType } = require("./stock-validator");
const { generateLotNumber } = require("./lot-number-generator");
const { generateReferenceNo, normalizeInvitedDealers } = require("./auction-inputs");
const { simulateStockLotPrices } = require("../integrations/stock-lot-simulation-service");
const { STRING, AUCTION_STATUS, LOT_STATUS, reject, text } = c;

const COPIED = ["sloc", "category", "orderId", "item", "materialNo", "type_code", "gsm", "width", "length",
  "roll_od", "coreType", "rollsPerPack", "net_wt", "age", "prod_code", "sales_office", "stockClass",
  "aval_qty", "grood_wt", "sto_no", "plant", "floorPrice"];
const NUMERIC = ["gsm", "width", "length", "roll_od", "rollsPerPack", "net_wt", "aval_qty", "grood_wt", "floorPrice"];

function externalFailure(req, error, message) {
  if (error.statusCode === 501) return reject(req, 501, error.message, STRING.LOG_REASONS.PROCESSING_FAILED);
  return reject(req, 502, message, error.message || STRING.LOG_REASONS.PROCESSING_FAILED);
}

async function prepare(req) {
  const { file, stockType, invitedDealers, plant, startDateTime, validityEndDateTime } = req.data;
  const start = Date.parse(startDateTime);
  const end = Date.parse(validityEndDateTime);
  if (!(end > start)) return reject(req, 400, STRING.ERRORS.VALID_BIDDING_TIMES_REQUIRED);

  let dealers, rows;
  try {
    dealers = normalizeInvitedDealers(invitedDealers);
    rows = parseExcel(validateAndReadExcel(file));
  } catch (error) {
    return reject(req, 400, error.message, STRING.LOG_REASONS.FILE_VALIDATION_FAILED);
  }
  if (!rows.length) return reject(req, 400, STRING.ERRORS.EXCEL_FILE_EMPTY);
  if (plant) rows.forEach((row) => (row.plant = plant));

  let erp;
  try {
    erp = await validateERPOrders(rows, req);
  } catch (error) {
    return externalFailure(req, error, STRING.ERRORS.SALES_ORDER_LOOKUP_FAILED);
  }
  let prices = { floorPriceByExcelRow: new Map(), errors: [] };
  if (!erp.errors.length) {
    try {
      prices = await simulateStockLotPrices(rows, stockType, plant, req);
    } catch (error) {
      return externalFailure(req, error, STRING.ERRORS.STOCK_LOT_PRICE_LOOKUP_FAILED);
    }
  }
  for (const row of rows) {
    row.erpCustomerId = erp.customerByOrder.get(text(row.orderId));
    row.floorPrice = prices.floorPriceByExcelRow.get(row.excelRow);
  }
  return { rows, dealers, erp, prices };
}

/** Maps a free-text column (code or description) to its code list code. */
async function resolveCodes(rows, entity, field, target, errorCode, errors) {
  if (!rows.some((row) => text(row[field]))) return rows.forEach((row) => (row[target] = null));
  const index = new Map();
  for (const r of await SELECT.from(entity).columns("code", "description")) {
    index.set(text(r.code).toUpperCase(), r.code);
    index.set(text(r.description).toUpperCase(), r.code);
  }
  for (const row of rows) {
    const value = text(row[field]);
    row[target] = value ? index.get(value.toUpperCase()) ?? null : null;
    if (value && !row[target]) {
      errors.push({ excelRow: row.excelRow, fieldName: field, errorCode, message: STRING.ERRORS[errorCode], sourceValue: value });
    }
  }
}

async function validate(req, { rows, erp, prices }) {
  const { StockLots, StockLotTypes } = c.db();
  const { PaperMachine, SubPacking } = cds.entities("itc.migration");
  const stockType = normalizeStockType(req.data.stockType);
  const errors = [...prices.errors];

  const existing = await SELECT.from(StockLots).columns("orderId", "item", "age", "sloc");
  const duplicates = validateDuplicates(rows, existing);
  if (duplicates.length) {
    errors.push(...duplicates);
  } else {
    const typeRecord = await SELECT.one.from(StockLotTypes).where({ code: stockType, active: true });
    errors.push(...validateStockRows(rows, req.data.stockType, typeRecord));
    await resolveCodes(rows, PaperMachine, "machine", "machineCode", "PAPER_MACHINE_NOT_FOUND", errors);
    await resolveCodes(rows, SubPacking, "packing", "packingCode", "SUB_PACKING_NOT_FOUND", errors);
    errors.push(...erp.errors);
  }
  return { stockType, errors: errors.map(toError) };
}

function toError(e) {
  return {
    excelRow: e.excelRow ?? 0,
    fieldName: e.fieldName ?? null,
    errorCode: e.errorCode || "VALIDATION_ERROR",
    message: e.message,
    sourceValue: e.sourceValue == null ? null : String(e.sourceValue).substring(0, 255),
  };
}

const rejectedCount = (errors) => new Set(errors.map((e) => e.excelRow).filter((n) => n > 0)).size;
const summarize = (errors, fallback) =>
  [...new Set(errors.map((e) => e.message).filter(Boolean))].join("; ") || fallback;

function toPreviewRow(row) {
  const result = {
    excelRow: row.excelRow, lotNumber: null, status: LOT_STATUS.OPEN, description: row.description,
    machine: row.machine ?? null, machineCode: row.machineCode ?? null,
    packing: row.packing ?? null, packingCode: row.packingCode ?? null,
  };
  for (const key of COPIED) {
    result[key] = NUMERIC.includes(key) && !Number.isFinite(row[key]) ? null : row[key];
  }
  return result;
}

async function preview(req) {
  const prepared = await prepare(req);
  const { stockType, errors } = await validate(req, prepared);
  const valid = !errors.length;
  const { fileName, plant, startDateTime, validityEndDateTime } = req.data;
  return {
    status: valid ? "READY_TO_SAVE" : "VALIDATION_FAILED",
    totalRows: prepared.rows.length,
    acceptedRows: valid ? prepared.rows.length : 0,
    rejectedRows: rejectedCount(errors),
    message: summarize(errors, valid
      ? STRING.ERRORS.STOCK_LOT_UPLOAD_READY_TO_SAVE
      : STRING.ERRORS.STOCK_LOT_UPLOAD_VALIDATION_FAILED),
    errors,
    fileName: fileName || "stock-lot-upload.xlsx",
    stockType, plant, startDateTime, validityEndDateTime,
    invitedDealers: prepared.dealers,
    stockLots: prepared.rows.map(toPreviewRow),
  };
}

/** Records the failed batch and returns normally, so that it is committed. */
async function saveFailed(uploadBatchID, totalRows, errors, fallback) {
  const { UploadBatches, StockLotUploadErrors } = c.db();
  const message = summarize(errors, fallback);
  const rejectedRows = rejectedCount(errors);
  await INSERT.into(StockLotUploadErrors).entries(
    errors.map((e) => ({ ...e, ID: randomUUID(), uploadBatch_ID: uploadBatchID })),
  );
  await UPDATE(UploadBatches)
    .set({ status: "VALIDATION_FAILED", acceptedRows: 0, rejectedRows, errorMessage: message })
    .where({ ID: uploadBatchID });
  c.logger.warn(STRING.LOG_MESSAGES.UPLOAD_VALIDATION_FAILED, {
    event: STRING.LOG_EVENTS.UPLOAD_VALIDATION_FAILED,
    uploadBatchID, totalRows, rejectedRows, errorCount: errors.length,
  });
  return { uploadBatchID, status: "VALIDATION_FAILED", totalRows, acceptedRows: 0, rejectedRows, message, errors };
}

async function upload(req) {
  const prepared = await prepare(req);
  const { rows, dealers } = prepared;
  const { UploadBatches, StockLotAuctions, StockLotInvitedDealers, StockLots } = c.db();
  const { fileName, startDateTime, validityEndDateTime } = req.data;
  const uploadBatchID = randomUUID();
  const uploadedAt = new Date();

  await INSERT.into(UploadBatches).entries({
    ID: uploadBatchID,
    fileName: fileName || "stock-lot-upload.xlsx",
    uploadedBy: req.user.id,
    uploadedAt: uploadedAt.toISOString(),
    status: "VALIDATING",
    totalRows: rows.length,
  });

  const { stockType, errors } = await validate(req, prepared);
  if (errors.length) {
    return saveFailed(uploadBatchID, rows.length, errors, STRING.ERRORS.STOCK_LOT_UPLOAD_VALIDATION_FAILED);
  }

  const referenceNo = generateReferenceNo(uploadedAt);
  const lots = [];
  try {
    for (const row of rows) {
      const lot = {
        ID: randomUUID(),
        lotNumber: await generateLotNumber(cds.tx(req), row),
        status: LOT_STATUS.OPEN,
        uploadBatch_ID: uploadBatchID,
        auction_referenceNo: referenceNo,
        machine_code: row.machineCode,
        packing_code: row.packingCode,
      };
      for (const key of COPIED) lot[key] = row[key];
      lots.push(lot);
    }
  } catch (error) {
    const failure = [toError({ fieldName: "lotNumber", errorCode: "LOT_NUMBER_GENERATION_ERROR", message: error.message })];
    return saveFailed(uploadBatchID, rows.length, failure, STRING.ERRORS.STOCK_LOT_NUMBER_GENERATION_FAILED);
  }

  await INSERT.into(StockLotAuctions).entries({
    referenceNo,
    uploadedAt: uploadedAt.toISOString(),
    startDateTime,
    validityEndDateTime,
    bidsReceived: 0,
    status: Date.parse(startDateTime) > Date.now() ? AUCTION_STATUS.UPLOADED : AUCTION_STATUS.OPEN,
    stockType_code: stockType,
    uploadBatch_ID: uploadBatchID,
  });
  await INSERT.into(StockLotInvitedDealers).entries(
    dealers.map(({ customerId, customerName, customerEmail }) => ({
      ID: randomUUID(), auction_referenceNo: referenceNo, customerId, customerName, customerEmail,
    })),
  );
  await INSERT.into(StockLots).entries(lots);
  await UPDATE(UploadBatches)
    .set({ status: "COMPLETED", acceptedRows: lots.length, rejectedRows: 0, errorMessage: null })
    .where({ ID: uploadBatchID });

  req.on("succeeded", () =>
    c.logger.info(STRING.LOG_MESSAGES.UPLOAD_COMPLETED, {
      event: STRING.LOG_EVENTS.UPLOAD_COMPLETED, uploadBatchID, referenceNo, totalRows: rows.length,
    }),
  );
  return {
    uploadBatchID, status: "COMPLETED", totalRows: rows.length, acceptedRows: lots.length,
    rejectedRows: 0, message: STRING.ERRORS.STOCK_LOTS_UPLOADED, errors: [], referenceNo,
  };
}

module.exports = { preview, upload };
