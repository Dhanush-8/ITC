const ExcelJS = require("exceljs");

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
      machine: lot.machine,
      availableQty: lot.aval_qty,
      packing:lot.packing,
      gsm:lot.gsm,
      width: lot.width,
      length: lot.length,
      rollOd : lot.roll_OD,
      core_type: lot.core_type,
      age: lot.age,
      netWt: lot.net_weight,
      bidQty: existingBid?.bidQty,
      availableQty: lot.availableQty,
      bidPrice: existingBid?.bidPrice,
      deliveryAddress: existingBid?.deliveryAddress,
    });
  }

  worksheet.eachRow((row) => {
    row.eachCell((cell) => {
      cell.protection = { locked: true };
    });
  });

  const editableColumnNumbers = ["bidQty", "bidPrice", "deliveryAddress"].map(
    (key) => worksheet.getColumn(key).number,
  );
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

module.exports = {
  createBidWorkbook,
};
