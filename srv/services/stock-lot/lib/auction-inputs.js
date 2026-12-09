const XLSX = require("xlsx");
const { randomUUID } = require("node:crypto");

function normalizeInvitedDealers(value) {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error("At least one invited dealer is required");
  }

  const seenCustomerIds = new Set();
  return value.map((dealer, index) => {
    const customerId = String(dealer?.customerId ?? "").trim();
    const customerName = String(dealer?.customerName ?? "").trim();

    if (!customerId || !customerName) {
      throw new Error(
        `Invited dealer ${index + 1} must include a customer ID and name`,
      );
    }

    if (seenCustomerIds.has(customerId)) {
      throw new Error(`Customer ${customerId} was invited more than once`);
    }

    seenCustomerIds.add(customerId);
    return { customerId, customerName };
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
    throw new Error("Bid workbook does not contain any sheets");
  }

  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], {
    header: 1,
    raw: false,
    defval: "",
    blankrows: false,
  });

  if (rows.length < 2) {
    throw new Error("The bid workbook contains no rows");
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
  };
  const missingHeaders = Object.entries(columnIndexes)
    .filter(([, index]) => index < 0)
    .map(([name]) => name);

  if (missingHeaders.length > 0) {
    throw new Error(
      `Bid workbook is missing required columns: ${missingHeaders.join(", ")}`,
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
      },
    ];
  });
}

module.exports = {
  generateReferenceNo,
  normalizeInvitedDealers,
  parseBidWorkbook,
};
