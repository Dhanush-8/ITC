const XLSX = require("xlsx");
const { randomUUID } = require("node:crypto");
const STRING = require("../../../utils/constants/stocklot-strings");

function normalizeInvitedDealers(value) {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(STRING.ERRORS.NO_INVITED_DEALERS);
  }

  const seenCustomerIds = new Set();
  return value.map((dealer, index) => {
    const customerId = String(dealer?.customerId ?? "").trim();
    const customerName = String(dealer?.customerName ?? "").trim();
    const customerEmail = String(dealer?.customerEmail ?? "").trim();

    if (!customerId || !customerName) {
      throw new Error(
        STRING.ERRORS.INVITED_DEALER_REQUIRED.replace(
          "{index}",
          String(index + 1),
        ),
      );
    }

    if (seenCustomerIds.has(customerId)) {
      throw new Error(
        STRING.ERRORS.DUPLICATE_INVITED_DEALER.replace(
          "{customerId}",
          customerId,
        ),
      );
    }

    seenCustomerIds.add(customerId);
    return { customerId, customerName, customerEmail: customerEmail || null };
  });
}

function generateReferenceNo(uploadedAt) {
  const yearMonth = uploadedAt.toISOString().slice(0, 7).replace("-", "");
  const suffix = randomUUID().replace(/-/g, "").slice(0, 20).toUpperCase();
  return `${yearMonth}-${suffix}`;
}

function parseBidWorkbook(workbook) {
  const sheetName = workbook.SheetNames?.[0];
  if (!sheetName) {
    throw new Error(STRING.ERRORS.BID_WORKBOOK_NO_SHEETS);
  }

  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], {
    header: 1,
    raw: false,
    defval: "",
    blankrows: false,
  });

  if (rows.length < 2) {
    throw new Error(STRING.ERRORS.BID_WORKBOOK_NO_ROWS);
  }

  const headers = rows[0].map((value) =>
    String(value ?? "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, ""),
  );
  const columnIndexes = {
    stockLotID: headers.indexOf("STOCKLOTID"),
    bidQty: headers.indexOf("BIDQUANTITY"),
    bidPrice: headers.indexOf("BIDPRICE"),
    deliveryAddress: headers.indexOf("DELIVERYADDRESS"),
    consignee: headers.indexOf("CONSIGNEE"),
  };
  const missingHeaders = Object.entries(columnIndexes)
    .filter(([name, index]) => name !== "consignee" && index < 0)
    .map(([name]) => name);

  if (missingHeaders.length > 0) {
    throw new Error(
      STRING.ERRORS.BID_WORKBOOK_MISSING_COLUMNS.replace(
        "{columns}",
        missingHeaders.join(", "),
      ),
    );
  }

  return rows.slice(1).flatMap((row) => {
    const hasBidValues = ["bidQty", "bidPrice", "deliveryAddress"].some(
      (field) => String(row[columnIndexes[field]] ?? "").trim(),
    );
    if (!hasBidValues) {
      return [];
    }

    return [
      {
        stockLotID: row[columnIndexes.stockLotID],
        bidQty: row[columnIndexes.bidQty],
        bidPrice: row[columnIndexes.bidPrice],
        deliveryAddress: row[columnIndexes.deliveryAddress],
        consignee:
          columnIndexes.consignee >= 0
            ? row[columnIndexes.consignee]
            : "",
      },
    ];
  });
}

module.exports = {
  generateReferenceNo,
  normalizeInvitedDealers,
  parseBidWorkbook,
};
