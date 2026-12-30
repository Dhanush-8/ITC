const ExcelJS = require("exceljs");

const STOCK_LOT_UPLOAD_HEADERS = [
  "paper machine",
  "sloc",
  "catgry",
  "order id",
  "item",
  "mat_no",
  "packing",
  "gsm",
  "width",
  "length",
  "rool_od",
  "Core Type",
  "rolls_per_pack",
  "net_wt",
  "Age",
  "prod_code",
  "sales_office",
  "type_code",
  "desct",
  "aval_qty",
  "gross_wt",
  "sto_no",
  "rej_reason",
  "no_of_batch",
];

const NUMERIC_STOCK_LOT_UPLOAD_HEADERS = new Set([
  "gsm",
  "width",
  "length",
  "rool_od",
  "rolls_per_pack",
  "net_wt",
  "aval_qty",
  "gross_wt",
]);

async function createStockLotUploadTemplate() {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Stock Lot Upload");

  worksheet.addRow(STOCK_LOT_UPLOAD_HEADERS);
  worksheet.views = [{ state: "frozen", ySplit: 1, topLeftCell: "A2" }];

  const mandatoryHeaders = new Set([
    "sloc",
    "order id",
    "item",
    "mat_no",
    "Age",
  ]);

  const headerRow = worksheet.getRow(1);
  headerRow.height = 28;
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.alignment = { vertical: "middle", wrapText: true };

  STOCK_LOT_UPLOAD_HEADERS.forEach((header, index) => {
    const column = worksheet.getColumn(index + 1);
    column.width = Math.max(12, header.length + 2);

    const headerCell = headerRow.getCell(index + 1);
    headerCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: {
        argb: mandatoryHeaders.has(header)
          ? "FFC00000"
          : "FF4472C4",
      },
    };
    headerCell.border = {
      top: { style: "thin", color: { argb: "FF808080" } },
      left: { style: "thin", color: { argb: "FF808080" } },
      bottom: { style: "thin", color: { argb: "FF808080" } },
      right: { style: "thin", color: { argb: "FF808080" } },
    };

    const commentParts = [
      `Expected type: ${NUMERIC_STOCK_LOT_UPLOAD_HEADERS.has(header) ? "Number" : "Text"}`,
    ];
    if (mandatoryHeaders.has(header)) commentParts.push("Mandatory field");
    headerCell.note = commentParts.join("\n");

    headerCell.protection = { locked: true };
  });

  for (let rowNumber = 2; rowNumber <= 1000; rowNumber += 1) {
    for (let columnNumber = 1; columnNumber <= STOCK_LOT_UPLOAD_HEADERS.length; columnNumber += 1) {
      worksheet.getCell(rowNumber, columnNumber).protection = {
        locked: false,
      };
    }
  }

  await worksheet.protect("StockLotUpload", {
    selectLockedCells: false,
    selectUnlockedCells: true,
    formatRows: false,
    formatColumns: false,
  });

  worksheet.autoFilter = {
    from: "A1",
    to: `${worksheet.getColumn(STOCK_LOT_UPLOAD_HEADERS.length).letter}1`,
  };

  return workbook.xlsx.writeBuffer();
}

async function createBidWorkbook(lots, existingBids) {
  const bidsByStockLot = new Map(
    existingBids.map((bid) => [bid.stockLot_ID, bid]),
  );
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Auction Bids");

  worksheet.columns = [
    { header: "Stock Lot ID", key: "stockLotID", width: 38 },
    { header: "Lot Number", key: "lotNumber", width: 20 },
    { header: "machine", key: "machine", width: 20 },
    { header: "Material No", key: "materialNo", width: 18 },
    { header: "Description", key: "description", width: 30 },
    { header: "packing", key: "packing", width: 20 },
    { header: "GSM", key: "gsm", width: 10 },
    { header: "Width", key: "width", width: 10 },
    { header: "Length", key: "length", width: 10 },
    { header: "Roll OD", key: "rollOd", width: 10 },
    { header: "Core Type", key: "coreType", width: 15 },
    { header: "Age", key: "age", width: 10 },
    { header: "Net Weight", key: "netWt", width: 15 },
    { header: "Available Quantity", key: "availableQty", width: 20 },
    { header: "Bid Quantity", key: "bidQty", width: 16 },
    { header: "Bid Price", key: "bidPrice", width: 16 },
    { header: "Delivery Address", key: "deliveryAddress", width: 40 },
    { header: "Consignee", key: "consignee", width: 30 },
  ];
  worksheet.getColumn("stockLotID").hidden = true;
  worksheet.getRow(1).font = { bold: true };

  for (const lot of lots) {
    const existingBid = bidsByStockLot.get(lot.ID);
    worksheet.addRow({
      stockLotID: lot.ID,
      lotNumber: lot.lotNumber,
      materialNo: lot.materialNo,
      description: lot.description,
      machine: lot.machine_code ?? lot.machine,
      availableQty: lot.aval_qty,
      packing: lot.packing_code ?? lot.packing,
      gsm:lot.gsm,
      width: lot.width,
      length: lot.length,
      rollOd : lot.roll_OD,
      core_type: lot.core_type,
      age: lot.age,
      netWt: lot.net_weight,
      bidQty: existingBid?.bidQty,
      bidPrice: existingBid?.bidPrice,
      deliveryAddress: existingBid?.deliveryAddress,
      consignee: existingBid?.consignee,
    });
  }

  worksheet.eachRow((row) => {
    row.eachCell((cell) => {
      cell.protection = { locked: true };
    });
  });

  const editableColumnNumbers = [
    "bidQty",
    "bidPrice",
    "deliveryAddress",
    "consignee",
  ].map((key) => worksheet.getColumn(key).number);
  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    for (const columnNumber of editableColumnNumbers) {
      const cell = worksheet.getCell(rowNumber, columnNumber);
      cell.protection = { locked: false };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFF2CC" },
      };
    }
  }

  await worksheet.protect("BidTemplate", {
    selectLockedCells: true,
    selectUnlockedCells: true,
  });

  return workbook.xlsx.writeBuffer();
}

async function createStockLotsWorkbook(lots, auction, invitation, bids) {
  const bidsByStockLot = new Map(
    bids.map((bid) => [bid.stockLot_ID, bid]),
  );
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Stock Lots");

  worksheet.columns = [
    { header: "Reference No", key: "referenceNo", width: 22 },
    { header: "Auction Status", key: "status", width: 18 },
    { header: "Customer ID", key: "customerId", width: 20 },
    { header: "Customer Name", key: "customerName", width: 28 },
    { header: "Stock Lot ID", key: "stockLotID", width: 38 },
    { header: "Lot Number", key: "lotNumber", width: 20 },
    { header: "Plant", key: "plant", width: 12 },
    { header: "Paper Machine", key: "paperMachine", width: 20 },
    { header: "Package", key: "packing", width: 20 },
    { header: "SLOC", key: "sloc", width: 14 },
    { header: "Category", key: "category", width: 16 },
    { header: "Order ID", key: "orderId", width: 18 },
    { header: "Item", key: "item", width: 12 },
    { header: "Material No", key: "materialNo", width: 18 },
    { header: "Description", key: "description", width: 30 },
    { header: "Product Code", key: "productCode", width: 18 },
    { header: "Type Code", key: "typeCode", width: 16 },
    { header: "Stock Type", key: "stockType", width: 16 },
    { header: "Stock Class", key: "stockClass", width: 14 },
    { header: "GSM", key: "gsm", width: 12 },
    { header: "Width", key: "width", width: 12 },
    { header: "Length", key: "length", width: 12 },
    { header: "Roll OD", key: "rollOD", width: 12 },
    { header: "Core Type", key: "coreType", width: 16 },
    { header: "Rolls Per Pack", key: "rollsPerPack", width: 18 },
    { header: "Net Weight", key: "netWeight", width: 16 },
    { header: "Available Quantity", key: "availableQty", width: 20 },
    { header: "Gross Weight", key: "grossWeight", width: 16 },
    { header: "Age", key: "age", width: 14 },
    { header: "STO No", key: "stoNo", width: 18 },
    { header: "Bid Status", key: "bidStatus", width: 16 },
    { header: "Bid Quantity", key: "bidQty", width: 16 },
    { header: "Bid Price", key: "bidPrice", width: 16 },
    { header: "Delivery Address", key: "deliveryAddress", width: 40 },
    { header: "Consignee", key: "consignee", width: 30 },
  ];
  worksheet.getRow(1).font = { bold: true };

  for (const lot of lots) {
    const bid = bidsByStockLot.get(lot.ID);
    worksheet.addRow({
      referenceNo: auction.referenceNo,
      status: auction.status,
      customerId: invitation?.customerId ?? "",
      customerName: invitation?.customerName ?? "",
      stockLotID: lot.ID,
      lotNumber: lot.lotNumber,
      plant: lot.plant,
      paperMachine: lot.machine_code ?? lot.machine,
      packing: lot.packing_code ?? lot.packing,
      sloc: lot.sloc,
      category: lot.category,
      orderId: lot.orderId,
      item: lot.item,
      materialNo: lot.materialNo,
      description: lot.description,
      productCode: lot.prod_code,
      typeCode: lot.type_code,
      stockType: auction.stockType_code ?? null,
      stockClass: lot.stockClass,
      gsm: lot.gsm,
      width: lot.width,
      length: lot.length,
      rollOD: lot.roll_od,
      coreType: lot.coreType,
      rollsPerPack: lot.rollsPerPack,
      netWeight: lot.net_wt,
      availableQty: lot.aval_qty,
      grossWeight: lot.grood_wt,
      age: lot.age,
      stoNo: lot.sto_no,
      bidStatus: bid?.status ?? "",
      bidQty: bid?.bidQty ?? "",
      bidPrice: bid?.bidPrice ?? "",
      deliveryAddress: bid?.deliveryAddress ?? "",
      consignee: bid?.consignee ?? "",
    });
  }

  return workbook.xlsx.writeBuffer();
}

module.exports = {
  createStockLotUploadTemplate,
  createBidWorkbook,
  createStockLotsWorkbook,
};
