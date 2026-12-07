const cds = require("@sap/cds");
const { randomUUID } = require("node:crypto");
const ExcelJS = require("exceljs");
const XLSX = require("xlsx");
const { validateAndReadExcel } = require("./lib/file-validator");

const { parseExcel } = require("./lib/excel-parser");

const { validateDuplicates } = require("./lib/duplicate-validator");

const { validateStockRows } = require("./lib/stock-validator");

const { validateERPOrders } = require("./lib/erp-validator");

const { generateLotNumber } = require("./lib/lot-number-generator");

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
  const uniqueSuffix = randomUUID().replace(/-/g, "").slice(0, 20).toUpperCase();
  return `${yearMonth}-${uniqueSuffix}`;
}

function parseBidWorkbook(workbook) {
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, {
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
  const headerIndexes = {
    stockLotID: headers.indexOf("STOCKLOTID"),
    bidQty: headers.indexOf("BIDQUANTITY"),
    bidPrice: headers.indexOf("BIDPRICE"),
    deliveryAddress: headers.indexOf("DELIVERYADDRESS"),
  };
  const missingHeaders = Object.entries(headerIndexes)
    .filter(([, index]) => index < 0)
    .map(([name]) => name);

  if (missingHeaders.length > 0) {
    throw new Error(
      `Bid workbook is missing required columns: ${missingHeaders.join(", ")}`,
    );
  }

  const bids = [];
  for (const row of rows.slice(1)) {
    const bidQty = row[headerIndexes.bidQty];
    const bidPrice = row[headerIndexes.bidPrice];
    const deliveryAddress = row[headerIndexes.deliveryAddress];
    const hasBidValues = [bidQty, bidPrice, deliveryAddress].some((value) =>
      String(value ?? "").trim(),
    );
    if (!hasBidValues) {
      continue;
    }

    bids.push({
      stockLotID: row[headerIndexes.stockLotID],
      bidQty,
      bidPrice,
      deliveryAddress,
    });
  }

  return bids;
}

module.exports = cds.service.impl(async function () {
  const { salesLot, stockLotItem } = cds.entities;

  const {
    UploadBatches,
    StockLotAuctions,
    StockLotInvitedDealers,
    StockLots,
    StockLotBids,
    StockLotBidHistory,
    StockLotUploadErrors,
  } = cds.entities("itc.stockbidding");

  const updateAuctionStatuses = async (tx) => {
    const now = new Date();
    await tx.run(
      UPDATE(StockLotAuctions)
        .set({ status: "CLOSED" })
        .where({
          status: { in: ["UPLOADED", "OPEN"] },
          validityEndDateTime: { "<=": now },
        }),
    );
    await tx.run(
      UPDATE(StockLotAuctions)
        .set({ status: "OPEN" })
        .where({
          status: "UPLOADED",
          startDateTime: { "<=": now },
          validityEndDateTime: { ">": now },
        }),
    );
  };

  cds.once("served", () => {
    cds.spawn(updateAuctionStatuses);
    cds.spawn({ every: 60_000 }, updateAuctionStatuses);
  });

  this.on("getOpenAuctionReferences", async (req) => {
    const customerId = String(req.data.customerId ?? "").trim();
    if (!customerId) {
      return req.reject(400, "Customer ID is required");
    }

    const invitations = await SELECT.from(StockLotInvitedDealers)
      .columns("auction_referenceNo")
      .where({ customerId });

     console.log(JSON.stringify(invitations));
    const referenceNos = [
      ...new Set(
        invitations
          .map(({ auction_referenceNo }) => auction_referenceNo)
          .filter(Boolean),
      ),
    ];

    console.log("Reference Nos:", referenceNos);
    if (referenceNos.length === 0) {
      return [];
    }

    const now = new Date();
    return SELECT.from(StockLotAuctions)
      .columns("referenceNo")
      .where({
        referenceNo: { in: referenceNos },
        status: { in: ["UPLOADED", "OPEN"] },
        startDateTime: { "<=": now },
        validityEndDateTime: { ">": now },
      });
  });

  this.on("getSlotAuction", async (req) => {
    const referenceNo = String(req.data.referenceNo ?? "").trim();
    const customerId = String(req.data.customerId ?? "").trim();

    if (!referenceNo || !customerId) {
      return req.reject(400, "Reference number and customer ID are required");
    }

    const invitation = await SELECT.one.from(StockLotInvitedDealers).where({
      auction_referenceNo: referenceNo,
      customerId,
    });

    if (!invitation) {
      return req.reject(404, "Auction not found or customer is not invited");
    }

    return SELECT.from(StockLots).where({
      auction_referenceNo: referenceNo,
    });
  });

  this.on("getReviewerAuctionBids", async (req) => {
    const referenceNo = String(req.data.referenceNo ?? "").trim();
    const customerId = String(req.data.customerId ?? "").trim();

    if (!referenceNo) {
      return req.reject(400, "Reference number is required");
    }

    const auction = await SELECT.one.from(StockLotAuctions).where({
      referenceNo,
    });
    if (!auction) {
      return req.reject(404, "Auction was not found");
    }

    let invitations;
    if (customerId) {
      const invitation = await SELECT.one
        .from(StockLotInvitedDealers)
        .where({ auction_referenceNo: referenceNo, customerId });
      if (!invitation) {
        return req.reject(404, "Customer was not invited to this auction");
      }
      invitations = [invitation];
    } else {
      invitations = await SELECT.from(StockLotInvitedDealers).where({
        auction_referenceNo: referenceNo,
      });
    }

    const lots = await SELECT.from(StockLots).where({
      auction_referenceNo: referenceNo,
    });
    const invitationIds = invitations.map((invitation) => invitation.ID);
    const bids = invitationIds.length
      ? await SELECT.from(StockLotBids).where({
          invitedDealer_ID: { in: invitationIds },
        })
      : [];
    const bidsByDealerAndLot = new Map(
      bids.map((bid) => [
        `${bid.stockLot_ID}:${bid.invitedDealer_ID}`,
        bid,
      ]),
    );
    const resultInvitations = invitations.length ? invitations : [null];

    return lots.flatMap((lot) =>
      resultInvitations.map((invitation) => {
        const bid = invitation
          ? bidsByDealerAndLot.get(`${lot.ID}:${invitation.ID}`)
          : null;
        return {
          ...lot,
          customerId: invitation?.customerId ?? null,
          customerName: invitation?.customerName ?? null,
          bidPrice: bid?.bidPrice ?? null,
          bidQty: bid?.bidQty ?? null,
          deliveryAddress: bid?.deliveryAddress ?? null,
          bidStatus: bid ? bid.status || "SUBMITTED" : "NOT_SUBMITTED",
          bidCreatedAt: bid?.createdAt ?? null,
          bidModifiedAt: bid?.modifiedAt ?? null,
        };
      }),
    );
  });

  this.on("approveBid", async (req) => {
    const referenceNo = String(req.data.referenceNo ?? "").trim();
    const customerId = String(req.data.customerId ?? "").trim();
    const stockLotID = String(req.data.stockLotID ?? "").trim();

    if (!referenceNo || !customerId || !stockLotID) {
      return req.reject(
        400,
        "Reference number, customer ID, and stock lot ID are required",
      );
    }

    return cds.tx(async (tx) => {
      const invitation = await tx.run(
        SELECT.one.from(StockLotInvitedDealers).where({
          auction_referenceNo: referenceNo,
          customerId,
        }),
      );
      if (!invitation) {
        return req.reject(404, "Customer was not invited to this auction");
      }

      const stockLot = await tx.run(
        SELECT.one.from(StockLots).where({
          ID: stockLotID,
          auction_referenceNo: referenceNo,
        }),
      );
      if (!stockLot) {
        return req.reject(404, "Stock lot was not found in this auction");
      }

      const bidKey = {
        invitedDealer_ID: invitation.ID,
        stockLot_ID: stockLotID,
      };
      const bid = await tx.run(
        SELECT.one.from(StockLotBids).where(bidKey),
      );
      if (!bid) {
        return req.reject(404, "Bid was not found for this customer and lot");
      }

      await tx.run(
        UPDATE(StockLotBids).set({ status: "APPROVED" }).where(bidKey),
      );

      return {
        referenceNo,
        customerId,
        stockLotID,
        status: "APPROVED",
      };
    });
  });

  this.on("submitBid", async (req) => {
    const referenceNo = String(req.data.referenceNo ?? "").trim();
    const customerId = String(req.data.customerId ?? "").trim();
    const bids = req.data.bids;

    if (!referenceNo || !customerId) {
      return req.reject(
        400,
        "Reference number and customer ID are required",
      );
    }
    if (!Array.isArray(bids) || bids.length === 0) {
      return req.reject(400, "At least one lot bid is required");
    }

    const normalizedBids = [];
    const seenStockLotIDs = new Set();
    for (let index = 0; index < bids.length; index += 1) {
      const bid = bids[index];
      const stockLotID = String(bid?.stockLotID ?? "").trim();
      const bidPrice = Number(bid?.bidPrice);
      const bidQty = Number(bid?.bidQty);
      const deliveryAddress = String(bid?.deliveryAddress ?? "").trim();

      if (!stockLotID) {
        return req.reject(400, `Bid ${index + 1} must include a stock lot ID`);
      }
      if (seenStockLotIDs.has(stockLotID)) {
        return req.reject(
          400,
          `Stock lot ${stockLotID} appears more than once in the bid list`,
        );
      }
      if (!Number.isFinite(bidPrice) || bidPrice <= 0) {
        return req.reject(
          400,
          `Bid ${index + 1} price must be greater than zero`,
        );
      }
      if (!Number.isFinite(bidQty) || bidQty <= 0) {
        return req.reject(
          400,
          `Bid ${index + 1} quantity must be greater than zero`,
        );
      }
      if (!deliveryAddress) {
        return req.reject(400, `Bid ${index + 1} requires a delivery address`);
      }

      seenStockLotIDs.add(stockLotID);
      normalizedBids.push({
        stockLotID,
        bidPrice,
        bidQty,
        deliveryAddress,
      });
    }

    const submission = await cds.tx(async (tx) => {
      const auction = await tx.run(
        SELECT.one.from(StockLotAuctions).where({ referenceNo }),
      );
      const invitation = await tx.run(
        SELECT.one.from(StockLotInvitedDealers).where({
          auction_referenceNo: referenceNo,
          customerId,
        }),
      );

      if (!auction || !invitation) {
        return req.reject(404, "Auction not found or customer is not invited");
      }

      const biddingPeriodEnded =
        auction.status === "CLOSED" ||
        (auction.validityEndDateTime &&
          new Date(auction.validityEndDateTime).getTime() <= Date.now());
      if (biddingPeriodEnded) {
        await tx.run(
          UPDATE(StockLotAuctions)
            .set({ status: "CLOSED" })
            .where({ referenceNo }),
        );
        return { biddingPeriodClosed: true };
      }

      for (let index = 0; index < normalizedBids.length; index += 1) {
        const bid = normalizedBids[index];
        const stockLot = await tx.run(
          SELECT.one.from(StockLots).where({
            ID: bid.stockLotID,
            auction_referenceNo: referenceNo,
          }),
        );

        if (!stockLot) {
          return req.reject(
            404,
            `Stock lot ${bid.stockLotID} was not found in this auction`,
          );
        }
        if (stockLot.aval_qty == null) {
          return req.reject(
            400,
            `Stock lot ${bid.stockLotID} has no available quantity`,
          );
        }

        const availableQty = Number(stockLot.aval_qty);
        if (!Number.isFinite(availableQty)) {
          return req.reject(
            400,
            `Stock lot ${bid.stockLotID} has an invalid available quantity`,
          );
        }
        if (bid.bidQty > availableQty) {
          return req.reject(
            400,
            `Bid quantity for stock lot ${bid.stockLotID} cannot exceed its available quantity`,
          );
        }
      }

      const dealerHasBid = await tx.run(
        SELECT.one.from(StockLotBids).where({
          invitedDealer_ID: invitation.ID,
        }),
      );
      const results = [];

      for (const bid of normalizedBids) {
        const bidKey = {
          invitedDealer_ID: invitation.ID,
          stockLot_ID: bid.stockLotID,
        };
        const existingBid = await tx.run(
          SELECT.one.from(StockLotBids).where(bidKey),
        );
        const bidValues = {
          bidPrice: bid.bidPrice,
          bidQty: bid.bidQty,
          deliveryAddress: bid.deliveryAddress,
          status: "SUBMITTED",
        };

        if (existingBid) {
          await tx.run(
            INSERT.into(StockLotBidHistory).entries({
              ID: randomUUID(),
              invitedDealer_ID: invitation.ID,
              stockLot_ID: bid.stockLotID,
              bidPrice: existingBid.bidPrice,
              bidQty: existingBid.bidQty,
              deliveryAddress: existingBid.deliveryAddress,
              status: existingBid.status,
              originalCreatedAt: existingBid.createdAt,
              originalCreatedBy: existingBid.createdBy,
              originalModifiedAt: existingBid.modifiedAt,
              originalModifiedBy: existingBid.modifiedBy,
            }),
          );
          await tx.run(UPDATE(StockLotBids).set(bidValues).where(bidKey));
        } else {
          await tx.run(
            INSERT.into(StockLotBids).entries({
              ...bidKey,
              ...bidValues,
            }),
          );
        }

        results.push({
          stockLotID: bid.stockLotID,
          ...bidValues,
          status: existingBid ? "UPDATED" : "SUBMITTED",
        });
      }

      if (!dealerHasBid) {
        await tx.run(
          UPDATE(StockLotAuctions)
            .set({ bidsReceived: Number(auction.bidsReceived || 0) + 1 })
            .where({ referenceNo }),
        );
      }

      return {
        referenceNo,
        bidsReceived: Number(auction.bidsReceived || 0) + (dealerHasBid ? 0 : 1),
        results,
      };
    });

    if (submission.biddingPeriodClosed) {
      return req.reject(409, "The bidding period is closed");
    }

    return submission;
  });

  this.on("downloadBidExcel", async (req) => {
    const referenceNo = String(req.data.referenceNo ?? "").trim();
    const customerId = String(req.data.customerId ?? "").trim();

    if (!referenceNo || !customerId) {
      return req.reject(400, "Reference number and customer ID are required");
    }

    const invitation = await SELECT.one.from(StockLotInvitedDealers).where({
      auction_referenceNo: referenceNo,
      customerId,
    });
    if (!invitation) {
      return req.reject(404, "Auction not found or customer is not invited");
    }

    const lots = await SELECT.from(StockLots).where({
      auction_referenceNo: referenceNo,
    });
    const existingBids = await SELECT.from(StockLotBids).where({
      invitedDealer_ID: invitation.ID,
    });
    const bidsByStockLot = new Map(
      existingBids.map((bid) => [bid.stockLot_ID, bid]),
    );
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Auction Bids");

    worksheet.columns = [
      { header: "Stock Lot ID", key: "stockLotID", width: 38 },
      { header: "Lot Number", key: "lotNumber", width: 20 },
      { header : "machine", key: "machine", width: 20 },
      { header: "Material No", key: "materialNo", width: 18 },
      { header: "Description", key: "description", width: 30 },
      { header: "packing", key: "packing", width: 20 },
      {header: "GSM", key: "gsm", width: 10 },
      { header: "Width", key: "width", width: 10 },
      { header: "Length", key: "length", width: 10 },
      { header: "Roll OD", key: "rollOd", width: 10 },
      { header: "Core Type", key: "coreType", width: 15 },
      {header:"Age", key: "age", width: 10 },
      {header: "Net Weight", key: "netWt", width: 15 },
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
        availableQty: lot.aval_qty,
        bidQty: existingBid?.bidQty,
        bidPrice: existingBid?.bidPrice,
        deliveryAddress: existingBid?.deliveryAddress,
      });
    }

    worksheet.eachRow((row) => {
      row.eachCell((cell) => {
        cell.protection = { locked: true };
      });
    });

    const editableColumns = ["bidQty", "bidPrice", "deliveryAddress"];
    for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber += 1) {
      for (const columnKey of editableColumns) {
        const cell = worksheet.getCell(
          rowNumber,
          worksheet.getColumn(columnKey).number,
        );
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

    const buffer = await workbook.xlsx.writeBuffer();
    return {
      fileName: `Stock_Lot_Bids_${referenceNo}.xlsx`,
      fileContent: buffer.toString("base64"),
    };
  });

  this.on("uploadBidExcel", async (req) => {
    const referenceNo = String(req.data.referenceNo ?? "").trim();
    const customerId = String(req.data.customerId ?? "").trim();
    let bids;

    try {
      const workbook = validateAndReadExcel(req.data.file);
      bids = parseBidWorkbook(workbook);
    } catch (error) {
      return req.reject(400, error.message);
    }

    return this.send("submitBid", { referenceNo, customerId, bids });
  });

  this.on("downloadExcel", async (req) => {
    // Read actual Sales Lots from the database
    const lots = await SELECT.from(salesLot).columns("*", {
      ref: ["stockType"],
      expand: ["*"],
    });

    // Read actual Stock Lot Items
    const items = await SELECT.from(stockLotItem);

    // Create workbook
    const workbook = new ExcelJS.Workbook();

    const worksheet = workbook.addWorksheet("Stock Lots");

    // Excel columns
    worksheet.columns = [
      { header: "Reference No", key: "referenceNo", width: 18 },
      { header: "Plant", key: "plant", width: 15 },
      { header: "Stock Type", key: "stockType", width: 15 },
      { header: "Start Date", key: "startDate", width: 20 },
      { header: "Validity", key: "validity", width: 20 },
      { header: "Sales Office", key: "salesOffice", width: 15 },
      { header: "STO No", key: "stoNo", width: 18 },
      { header: "Rejection Reason", key: "rejReason", width: 20 },

      { header: "Item", key: "item", width: 10 },
      { header: "Order ID", key: "orderId", width: 15 },
      { header: "Material No", key: "matNo", width: 15 },
      { header: "Description", key: "description", width: 25 },
      { header: "Product Code", key: "prodCode", width: 15 },
      { header: "Type Code", key: "typeCode", width: 15 },
      { header: "Paper Machine", key: "paperMachine", width: 18 },
      { header: "SLoc", key: "sloc", width: 12 },
      { header: "Packing", key: "packing", width: 15 },
      { header: "GSM", key: "gsm", width: 10 },
      { header: "Width", key: "width", width: 10 },
      { header: "Length", key: "length", width: 10 },
      { header: "Roll OD", key: "rollOd", width: 10 },
      { header: "Core Type", key: "coreType", width: 15 },
      { header: "Rolls Per ID", key: "rollsPerId", width: 12 },
      { header: "Age", key: "age", width: 10 },
      { header: "No Of Batch", key: "noOfBatch", width: 12 },

      // Editable fields
      { header: "Available Quantity", key: "avalQty", width: 20 },
      { header: "Net Weight", key: "netWt", width: 15 },
      { header: "Gross Weight", key: "grossWt", width: 15 },
    ];

    // Header styling
    worksheet.getRow(1).font = {
      bold: true,
    };

    worksheet.getRow(1).alignment = {
      vertical: "middle",
      horizontal: "center",
    };

    // Create Excel rows
    for (const lot of lots) {
      const lotItems = items.filter(
        (item) => item.lot_referenceNo === lot.referenceNo,
      );

      for (const item of lotItems) {
        worksheet.addRow({
          referenceNo: lot.referenceNo,

          // Plant is currently optional in our test data
          plant: lot.plant_ID || "",

          // Stock Type
          stockType: lot.stockType ? lot.stockType.type : "",

          startDate: lot.startDate,
          validity: lot.validity,
          salesOffice: lot.salesOffice,
          stoNo: lot.stoNo,
          rejReason: lot.rejReason,

          item: item.item,
          orderId: item.orderId,
          matNo: item.matNo,
          description: item.description,
          prodCode: item.prodCode,
          typeCode: item.typeCode,
          paperMachine: item.paperMachine,
          sloc: item.sloc,
          packing: item.packing,
          gsm: item.gsm,
          width: item.width,
          length: item.length,
          rollOd: item.rollOd,
          coreType: item.coreType,
          rollsPerId: item.rollsPerId,
          age: item.age,
          noOfBatch: item.noOfBatch,

          avalQty: item.avalQty,
          netWt: item.netWt,
          grossWt: item.grossWt,
        });
      }
    }

    // Protect all cells first
    worksheet.eachRow((row) => {
      row.eachCell((cell) => {
        cell.protection = {
          locked: true,
        };
      });
    });

    // Unlock only editable columns
    const editableColumns = ["avalQty", "netWt", "grossWt"];

    for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
      for (const columnKey of editableColumns) {
        const column = worksheet.getColumn(columnKey);
        const cell = worksheet.getCell(rowNumber, column.number);

        cell.protection = {
          locked: false,
        };

        // Highlight editable cells
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: {
            argb: "FFF2CC",
          },
        };
      }
    }

    // Protect worksheet
    await worksheet.protect("StockLotPOC", {
      selectLockedCells: true,
      selectUnlockedCells: true,
    });

    // Generate XLSX buffer
    const buffer = await workbook.xlsx.writeBuffer();

    // Return Excel file
    req._.res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );

    req._.res.setHeader(
      "Content-Disposition",
      'attachment; filename="Stock_Lots.xlsx"',
    );

    req._.res.setHeader("Content-Length", buffer.length);

    req._.res.end(buffer);
  });

  this.on("uploadExcel", async (req) => {
    const {
      file,
      fileName,
      stockType,
      invitedDealers,
      plant,
      startDateTime,
      validityEndDateTime,
    } = req.data;

    const startTime =
      startDateTime == null ? NaN : new Date(startDateTime).getTime();
    const endTime =
      validityEndDateTime == null
        ? NaN
        : new Date(validityEndDateTime).getTime();
    if (
      !Number.isFinite(startTime) ||
      !Number.isFinite(endTime) ||
      endTime <= startTime
    ) {
      return req.reject(
        400,
        "A valid bidding start and end time are required; the end must be after the start",
      );
    }

    // --------------------------------------------------
    // 1. Validate and parse the uploaded Excel file
    // --------------------------------------------------
    let normalizedInvitedDealers;
    try {
      normalizedInvitedDealers = normalizeInvitedDealers(invitedDealers);
    } catch (error) {
      return req.reject(400, error.message);
    }

    let rows;

    try {
      const workbook = validateAndReadExcel(file);

      rows = parseExcel(workbook);
      if (plant) {
        rows.forEach((row) => {
          row.plant = plant;
        });
      }

      if (!rows.length) {
        return req.reject(400, "Excel file contains no data rows");
      }
    } catch (error) {
      return req.reject(400, error.message);
    }


    // --------------------------------------------------
    // 2. Create upload batch and perform validations
    // --------------------------------------------------

    const batchID = randomUUID();
    const uploadedAt = new Date();
    const user = req.user;

    console.log("User ID:", user.id);
    console.log("User name:", user.attr?.name);
    console.log("User roles:", user.roles);
    const uploadedBy = req.user?.id || "UNKNOWN";

    return cds.tx(async (tx) => {
      const batch = {
        ID: batchID,
        fileName: fileName || "stock-lot-upload.xlsx",
        uploadedBy,
        uploadedAt,
        status: "PROCESSING",
        totalRows: rows.length,
        acceptedRows: 0,
        rejectedRows: 0,
      };

      await tx.run(INSERT.into(UploadBatches).entries(batch));

      let errors = [];

      // --------------------------------------------------
      // 3. Duplicate validation
      // --------------------------------------------------

      const existingStockLotKeys = await tx.run(
        SELECT.from(StockLots).columns("orderId", "item", "age", "sloc"),
      );
      const duplicateErrors = validateDuplicates(rows, existingStockLotKeys);

      if (duplicateErrors.length > 0) {
        errors.push(...duplicateErrors);

        // Required exact business error message
        return await saveFailedBatch(
          tx,
          batchID,
          rows.length,
          errors,
          "Duplicate records exist in the file please remove and upload",
        );
      }

      // --------------------------------------------------
      // 4. Stock type and mandatory field validation
      // --------------------------------------------------

      const stockErrors = validateStockRows(rows, stockType);

      errors.push(...stockErrors);

      // --------------------------------------------------
      // 5. ERP sales order validation
      // --------------------------------------------------

    //   if (errors.length === 0) {
    //     try {
    //       const erpErrors = await validateERPOrders(rows);

    //       errors.push(...erpErrors);
    //     } catch (error) {
    //       errors.push({
    //         excelRow: 0,
    //         fieldName: "ERP",
    //         errorCode: "ERP_INTEGRATION_ERROR",
    //         message: error.message,
    //       });
    //     }
    //   }

      // --------------------------------------------------
      // 6. Stop if any validation errors exist
      // --------------------------------------------------

      if (errors.length > 0) {
        return await saveFailedBatch(
          tx,
          batchID,
          rows.length,
          errors,
          "Stock lot upload validation failed",
        );
      }

      // --------------------------------------------------
      // 7. Generate lot numbers
      // --------------------------------------------------

      const stockLotEntries = [];
      const referenceNo = generateReferenceNo(uploadedAt);

      try {
        for (const row of rows) {
          const lotNumber = await generateLotNumber(tx, row);

          stockLotEntries.push({
            ID: randomUUID(),

            lotNumber,

            uploadBatch_ID: batchID,

            machine: row.machine,

            sloc: row.sloc,

            // Your CDS currently has a typo: categoty
            categoty: row.category,

            orderId: row.orderId,

            item: row.item,

            materialNo: row.materialNo,

            type_code: row.type_code,

            packing: row.packing,

            gsm: row.gsm,

            width: row.width,

            length: row.length,

            roll_od: row.roll_od,

            coreType: row.coreType,

            rollsPerPack: row.rollsPerPack,

            net_wt: row.net_wt,

            age: row.age,

            prod_code: row.prod_code,

            sales_office: row.sales_office,

            stockType: row.stockType,

            stockClass: row.stockClass,

            aval_qty: row.aval_qty,

            grood_wt: row.grood_wt,

            sto_no: row.sto_no,

            plant: row.plant,
            auction_referenceNo: referenceNo,
          });
        }
      } catch (error) {
        errors.push({
          excelRow: 0,
          fieldName: "lotNumber",
          errorCode: "LOT_NUMBER_GENERATION_ERROR",
          message: error.message,
        });

        return await saveFailedBatch(
          tx,
          batchID,
          rows.length,
          errors,
          "Unable to generate stock lot numbers",
        );
      }

      // --------------------------------------------------
      // 8. Save all stock lots
      // --------------------------------------------------

      await tx.run(
        INSERT.into(StockLotAuctions).entries({
          referenceNo,
          uploadedAt,
          startDateTime,
          validityEndDateTime,
          bidsReceived: 0,
          status: "UPLOADED",
          uploadBatch_ID: batchID,
        }),
      );

      await tx.run(
        INSERT.into(StockLotInvitedDealers).entries(
          normalizedInvitedDealers.map((dealer) => ({
            ID: randomUUID(),
            auction_referenceNo: referenceNo,
            customerId: dealer.customerId,
            customerName: dealer.customerName,
          })),
        ),
      );

      await tx.run(INSERT.into(StockLots).entries(stockLotEntries));

      // --------------------------------------------------
      // 9. Update batch as successful
      // --------------------------------------------------

      await tx.run(
        UPDATE(UploadBatches)
          .set({
            status: "COMPLETED",
            acceptedRows: stockLotEntries.length,
            rejectedRows: 0,
            errorMessage: null,
          })
          .where({ ID: batchID }),
      );

      // --------------------------------------------------
      // 10. Return success response
      // --------------------------------------------------

      return {
        uploadBatchID: batchID,
        status: "COMPLETED",
        totalRows: rows.length,
        acceptedRows: stockLotEntries.length,
        rejectedRows: 0,
        message: "Stock lots uploaded successfully",
        referenceNo,
      };
    });

    // --------------------------------------------------
    // Helper: Save validation failures
    // --------------------------------------------------

    async function saveFailedBatch(tx, batchID, totalRows, errors, message) {
      const errorEntries = errors.map((error) => ({
        ID: randomUUID(),

        uploadBatch_ID: batchID,

        excelRow: error.excelRow || 0,

        fieldName: error.fieldName || null,

        errorCode: error.errorCode || "VALIDATION_ERROR",

        message: error.message,

        sourceValue:
          error.sourceValue == null
            ? null
            : String(error.sourceValue).substring(0, 255),
      }));

      if (errorEntries.length > 0) {
        await tx.run(INSERT.into(StockLotUploadErrors).entries(errorEntries));
      }

      const rejectedRows = new Set(
        errors
          .map((error) => error.excelRow)
          .filter((rowNumber) => rowNumber > 0),
      ).size;

      await tx.run(
        UPDATE(UploadBatches)
          .set({
            status: "VALIDATION_FAILED",
            acceptedRows: 0,
            rejectedRows,
            errorMessage: message,
          })
          .where({ ID: batchID }),
      );

      return {
        uploadBatchID: batchID,
        status: "VALIDATION_FAILED",
        totalRows,
        acceptedRows: 0,
        rejectedRows,
        message,
      };
    }
  });
});
