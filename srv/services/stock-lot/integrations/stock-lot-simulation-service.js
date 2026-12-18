const { executeHttpRequest } = require("@sap-cloud-sdk/http-client");
const STRING = require("../../../utils/constants/stocklot-strings");

const SAP_DESTINATION = { destinationName: "pspdfid_200" };
const SAP_SERVICE_PATH = "/sap/opu/odata/sap/ZDEALER_PORTAL_SRV";
const MINIMUM_BATCH_SIZE = 10;
const BATCH_BOUNDARY = "Bapi_Simulate_batch";
const CHANGESET_BOUNDARY = "Bapi_Simulate_0";

function getSimulationInputErrors(rows, plant) {
  const errors = [];

  if (rows.length < MINIMUM_BATCH_SIZE) {
    errors.push({
      excelRow: 0,
      fieldName: "file",
      errorCode: "SAP_SIMULATION_MIN_ITEMS",
      message: STRING.ERRORS.SAP_SIMULATION_MIN_ITEMS,
    });
  }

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

function groupRowsAtMinimumSize(rows) {
  const batches = [];

  for (let index = 0; index < rows.length; index += MINIMUM_BATCH_SIZE) {
    batches.push(rows.slice(index, index + MINIMUM_BATCH_SIZE));
  }

  const lastBatch = batches[batches.length - 1];
  if (batches.length > 1 && lastBatch.length < MINIMUM_BATCH_SIZE) {
    batches[batches.length - 2].push(...batches.pop());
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
    pricesByItemNumber.set(itemNumber, condition.FloorPrice);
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

async function simulateStockLotPrices(rows, stockType, plant) {
  const errors = getSimulationInputErrors(rows, plant);
  const floorPriceByExcelRow = new Map();
  const hasInvalidInput = rows.some(
    (row) =>
      !String(row.materialNo ?? "").trim() ||
      !Number.isFinite(Number(row.aval_qty)),
  );

  if (errors.length > 0 || hasInvalidInput || !String(stockType ?? "").trim()) {
    return { floorPriceByExcelRow, errors };
  }

  const purchaseNumber = formatPurchaseNumber(new Date());
  const batches = groupRowsAtMinimumSize(rows);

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

    const response = await executeHttpRequest(
      SAP_DESTINATION,
      {
        method: "POST",
        url: `${SAP_SERVICE_PATH}/$batch`,
        data: buildBatchBody(payload),
        headers,
        responseType: "text",
      },
      {
        fetchCsrfToken: true,
      },
    );
    const simulationResponse = parseBatchResponse(response.data);
    const batchResult = collectFloorPrices(simulationResponse, batch);

    for (const [excelRow, floorPrice] of batchResult.floorPriceByExcelRow) {
      floorPriceByExcelRow.set(excelRow, floorPrice);
    }

    if (batchResult.errors.length > 0) {
      errors.push(...batchResult.errors);
      break;
    }
  }

  return { floorPriceByExcelRow, errors };
}

module.exports = {
  simulateStockLotPrices,
  groupRowsAtMinimumSize,
  buildSimulationPayload,
  parseBatchResponse,
  collectFloorPrices,
};
