const { connectToErp } = require("./erp-connection");
const STRING = require("../../../utils/constants/stocklot-strings");
const { getLogger } = require("../../../lib/logging/logger");

const BATCH_SIZE = 10;
const BATCH_BOUNDARY = "Bapi_Simulate_batch";
const CHANGESET_BOUNDARY = "Bapi_Simulate_0";
const stockLotLogger = getLogger(STRING.LOG_MODULES.STOCK_LOT);

function getSimulationInputErrors(rows, plant) {
  const errors = [];

  if (!String(plant ?? "").trim()) {
    errors.push({
      excelRow: 0,
      fieldName: "plant",
      errorCode: "SAP_SIMULATION_PLANT_REQUIRED",
      message: STRING.ERRORS.SAP_SIMULATION_PLANT_REQUIRED,
    });
  }

  for (const row of rows) {
    if (
      row.aval_qty === null ||
      row.aval_qty === undefined ||
      row.aval_qty === ""
    ) {
      errors.push({
        excelRow: row.excelRow,
        fieldName: "aval_qty",
        errorCode: "SAP_SIMULATION_QUANTITY_REQUIRED",
        message: STRING.ERRORS.SAP_SIMULATION_QUANTITY_REQUIRED,
        sourceValue: row.aval_qty,
      });
    }
  }

  return errors;
}

function groupRowsIntoBatches(rows) {
  const batches = [];

  for (let index = 0; index < rows.length; index += BATCH_SIZE) {
    batches.push(rows.slice(index, index + BATCH_SIZE));
  }

  return batches;
}

function formatPurchaseNumber(date) {
  const year = String(date.getFullYear()).slice(-2);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}${month}${day}`;
}

function buildSimulationPayload(rows, stockType, plant, purchaseNumber) {
  return {
    DocType: String(stockType ?? "")
      .trim()
      .replace(/^RB_/i, ""),
    SalesOrg: "1000",
    DistrChan: "10",
    Division: "00",
    PurchNo: purchaseNumber,
    PurchNoC: ".",
    SimulateHdrtoItemNAV: rows.map((row, index) => ({
      ItmNumber: String((index + 1) * 10).padStart(6, "0"),
      Material: String(row.materialNo ?? "").trim(),
      Plant: String(plant).trim(),
      ReqQty: String(row.aval_qty),
      TargetQty: "1",
    })),
    SimulateHdrtoPatnrNAV: [
      { PartnRole: "AG", PartnNumb: "0000000042" },
      { PartnRole: "WE", PartnNumb: "0000000042" },
    ],
    SimulateHdrtocondNav: [],
  };
}

function buildBatchBody(payload) {
  return [
    `--${BATCH_BOUNDARY}`,
    `Content-Type: multipart/mixed;boundary=${CHANGESET_BOUNDARY}`,
    "",
    `--${CHANGESET_BOUNDARY}`,
    "Content-Type:application/http",
    "Content-Transfer-Encoding:binary",
    "",
    "POST Simulate_ord_headSet HTTP/1.1",
    "Content-Type:application/json",
    "Accept:application/json",
    "",
    JSON.stringify(payload),
    `--${CHANGESET_BOUNDARY}--`,
    `--${BATCH_BOUNDARY}--`,
    "",
  ].join("\r\n");
}

function parseBatchResponse(data) {
  if (data && typeof data === "object" && !Buffer.isBuffer(data)) {
    return data;
  }

  const text = Buffer.isBuffer(data)
    ? data.toString("utf8")
    : String(data ?? "");
  const statusMatch = text.match(/HTTP\/1\.[01]\s+(\d{3})/i);
  if (
    statusMatch &&
    (Number(statusMatch[1]) < 200 || Number(statusMatch[1]) >= 300)
  ) {
    throw new Error(`SAP simulation returned HTTP ${statusMatch[1]}`);
  }

  const start = Math.min(
    ...[text.indexOf("{"), text.indexOf("[")].filter((index) => index >= 0),
  );
  if (!Number.isFinite(start)) {
    throw new Error("SAP simulation response did not contain JSON");
  }

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = start; index < text.length; index += 1) {
    const character = text[index];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (character === "\\") {
        escaped = true;
      } else if (character === '"') {
        inString = false;
      }
      continue;
    }

    if (character === '"') {
      inString = true;
    } else if (character === "{" || character === "[") {
      depth += 1;
    } else if (character === "}" || character === "]") {
      depth -= 1;
      if (depth === 0) {
        return JSON.parse(text.slice(start, index + 1));
      }
    }
  }

  throw new Error("SAP simulation response contained incomplete JSON");
}

function getResultRows(value) {
  if (Array.isArray(value)) {
    return value;
  }
  return Array.isArray(value?.results) ? value.results : [];
}

function collectFloorPrices(response, rows) {
  const responseBody = response?.d ?? response;
  const pricesByItemNumber = new Map();

  for (const condition of getResultRows(responseBody?.SimulateHdrtocondNav)) {
    if (String(condition.CondType ?? "").trim().toUpperCase() !== "ZFLP") {
      continue;
    }

    const itemNumber = String(condition.ItmNumber ?? "")
      .trim()
      .padStart(6, "0");
    pricesByItemNumber.set(
      itemNumber,
      condition.floorPrice ?? condition.FloorPrice,
    );
  }

  const floorPriceByExcelRow = new Map();
  const errors = [];

  rows.forEach((row, index) => {
    const itemNumber = String((index + 1) * 10).padStart(6, "0");
    const floorPrice = pricesByItemNumber.get(itemNumber);
    const numericFloorPrice = Number(floorPrice);

    if (
      floorPrice === null ||
      floorPrice === undefined ||
      String(floorPrice).trim() === "" ||
      !Number.isFinite(numericFloorPrice)
    ) {
      errors.push({
        excelRow: row.excelRow,
        fieldName: "floorPrice",
        errorCode: "FLOOR_PRICE_NOT_FOUND",
        message: STRING.ERRORS.FLOOR_PRICE_NOT_FOUND,
        sourceValue: row.materialNo,
      });
      return;
    }

    floorPriceByExcelRow.set(row.excelRow, numericFloorPrice);
  });

  return { floorPriceByExcelRow, errors };
}

async function simulateStockLotPrices(rows, stockType, plant, req) {
  const errors = getSimulationInputErrors(rows, plant);
  const floorPriceByExcelRow = new Map();
  const hasInvalidInput = rows.some(
    (row) =>
      !String(row.materialNo ?? "").trim() ||
      !Number.isFinite(Number(row.aval_qty)) ||
      Number(row.aval_qty) <= 0,
  );

  if (errors.length > 0 || hasInvalidInput || !String(stockType ?? "").trim()) {
    stockLotLogger.warn(STRING.LOG_MESSAGES.SAP_PRICE_SIMULATION_SKIPPED, {
      event: STRING.LOG_EVENTS.SAP_PRICE_SIMULATION_SKIPPED,
      outcome: STRING.LOG_OUTCOMES.DENIED,
      rowCount: rows.length,
      inputErrorCount: errors.length,
      invalidSimulationInput: hasInvalidInput,
      stockTypeProvided: Boolean(String(stockType ?? "").trim()),
    });
    return { floorPriceByExcelRow, errors };
  }

  const purchaseNumber = formatPurchaseNumber(new Date());
  const batches = groupRowsIntoBatches(rows);
  try {
    const erp = await connectToErp(req);

    for (const batch of batches) {
      const payload = buildSimulationPayload(
        batch,
        stockType,
        plant,
        purchaseNumber,
      );
      const headers = {
        Accept: "multipart/mixed",
        "Content-Type": `multipart/mixed;boundary=${BATCH_BOUNDARY}`,
      };

      const response = await erp.send({
        method: "POST",
        path: "/$batch",
        data: Buffer.from(buildBatchBody(payload)),
        headers,
      });
      const simulationResponse = parseBatchResponse(response);
      const batchResult = collectFloorPrices(simulationResponse, batch);

      for (const [excelRow, floorPrice] of batchResult.floorPriceByExcelRow) {
        floorPriceByExcelRow.set(excelRow, floorPrice);
      }

      if (batchResult.errors.length > 0) {
        errors.push(...batchResult.errors);
        break;
      }
    }
  } catch (error) {
    stockLotLogger.error(STRING.LOG_MESSAGES.SAP_PRICE_SIMULATION_FAILED, {
      event: STRING.LOG_EVENTS.SAP_PRICE_SIMULATION_FAILED,
      outcome: STRING.LOG_OUTCOMES.FAILURE,
      rowCount: rows.length,
      batchCount: batches.length,
      errorName: error?.name ?? typeof error,
      errorCode: error?.code ?? null,
    });
    throw error;
  }

  stockLotLogger[errors.length > 0 ? "warn" : "info"](
    STRING.LOG_MESSAGES.SAP_PRICE_SIMULATION_COMPLETED,
    {
      event: STRING.LOG_EVENTS.SAP_PRICE_SIMULATION_COMPLETED,
      outcome:
        errors.length > 0
          ? STRING.LOG_OUTCOMES.FAILURE
          : STRING.LOG_OUTCOMES.SUCCESS,
      rowCount: rows.length,
      batchCount: batches.length,
      floorPriceCount: floorPriceByExcelRow.size,
      errorCount: errors.length,
    },
  );

  return { floorPriceByExcelRow, errors };
}

module.exports = {
  simulateStockLotPrices,
  groupRowsIntoBatches,
  buildSimulationPayload,
  parseBatchResponse,
  collectFloorPrices,
};
