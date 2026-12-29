const cds = require("@sap/cds");
const { randomUUID } = require("node:crypto");
const ExcelJS = require("exceljs");
const { validateAndReadExcel } = require("./lib/file-validator");
const { parseExcel } = require("./lib/excel-parser");
const { validateDuplicates } = require("./lib/duplicate-validator");
const { validateERPOrders } = require("./lib/erp-validator");
const {
  simulateStockLotPrices,
} = require("./integrations/stock-lot-simulation-service");
const { connectToErp } = require("./integrations/erp-connection");
const {
  validateStockRows,
  normalizeStockType,
} = require("./lib/stock-validator");
const { generateLotNumber } = require("./lib/lot-number-generator");
const {
  generateReferenceNo,
  normalizeInvitedDealers,
  parseBidWorkbook,
} = require("./lib/auction-inputs");
const {
  createStockLotUploadTemplate,
  createBidWorkbook,
  createStockLotsWorkbook,
} = require("./lib/workbooks");
const StockLotEmailUtil = require("./lib/stock-lot-email-util");

const STRING = require("../../utils/constants/stocklot-strings");
const { DELETE, SELECT } = require("@sap/cds/lib/ql/cds-ql");
const { getLogger } = require("../../lib/logging/logger");
const {
  getApplicationRoles,
  getJwtClaims,
} = require("../../utils/commons/jwt-claims");
const { getEmailSearchUsername } = require("../../utils/commons/email-search");
const { getErp } = require("../../utils/commons/erp-context");

const stockLotLogger = getLogger(STRING.LOG_MODULES.STOCK_LOT);

function formatStockLotMessage(template, values = {}) {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ""));
}

function formatUploadValidationErrors(errors) {
  return errors.map((error) => ({
    excelRow: error.excelRow ?? 0,
    fieldName: error.fieldName ?? null,
    errorCode: error.errorCode || "VALIDATION_ERROR",
    message: error.message,
    sourceValue:
      error.sourceValue == null
        ? null
        : String(error.sourceValue).substring(0, 255),
  }));
}

function countRejectedUploadRows(errors) {
  return new Set(
    errors.map((error) => error.excelRow).filter((rowNumber) => rowNumber > 0),
  ).size;
}

function finiteNumberOrNull(value) {
  return Number.isFinite(value) ? value : null;
}

function summarizeUploadErrors(errors, fallbackMessage) {
  const distinctMessages = [
    ...new Set(errors.map((error) => error.message).filter(Boolean)),
  ];
  return distinctMessages.length > 0
    ? distinctMessages.join("; ")
    : fallbackMessage;
}

function logStockLotRequestCompleted(req, details = {}) {
  stockLotLogger.info(STRING.LOG_MESSAGES.REQUEST_COMPLETED, {
    event: STRING.LOG_EVENTS.REQUEST_COMPLETED,
    operation: req?.event || null,
    outcome: STRING.LOG_OUTCOMES.SUCCESS,
    userId: req?.user?.id || null,
    ...details,
  });
}

function toStockLotUploadPreviewRows(rows) {
  return rows.map((row) => ({
    excelRow: row.excelRow,
    lotNumber: null,
    status: "OPEN",
    machine: row.machine ?? null,
    machineCode: row.machineCode ?? null,
    sloc: row.sloc,
    category: row.category,
    orderId: row.orderId,
    item: row.item,
    materialNo: row.materialNo,
    type_code: row.type_code,
    packing: row.packing ?? null,
    packingCode: row.packingCode ?? null,
    gsm: finiteNumberOrNull(row.gsm),
    width: finiteNumberOrNull(row.width),
    length: finiteNumberOrNull(row.length),
    roll_od: finiteNumberOrNull(row.roll_od),
    coreType: row.coreType,
    rollsPerPack: finiteNumberOrNull(row.rollsPerPack),
    net_wt: finiteNumberOrNull(row.net_wt),
    age: row.age,
    prod_code: row.prod_code,
    sales_office: row.sales_office,
    stockClass: row.stockClass,
    aval_qty: finiteNumberOrNull(row.aval_qty),
    grood_wt: finiteNumberOrNull(row.grood_wt),
    sto_no: row.sto_no,
    plant: row.plant,
    description: row.description,
    floorPrice: finiteNumberOrNull(row.floorPrice),
  }));
}

function formatStockLotForResponse(lot) {
  const { machine_code, packing_code, ...lotDetails } = lot;
  return {
    ...lotDetails,
    machine: machine_code ?? lot.machine ?? null,
    packing: packing_code ?? lot.packing ?? null,
  };
}

function getAuctionStatusEnum() {
  const statusType =
    cds.model?.definitions?.["itc.stockbidding.AuctionStatus"];
  if (!statusType?.enum) {
    throw new Error("AuctionStatus enum is missing");
  }

  return Object.freeze(
    Object.fromEntries(
      Object.entries(statusType.enum).map(([name, definition]) => [
        name,
        definition.val ?? definition,
      ]),
    ),
  );
}

function getStockLotStatusEnum() {
  const statusType =
    cds.model?.definitions?.["itc.stockbidding.StockLotStatus"];
  if (!statusType?.enum) {
    throw new Error("StockLotStatus enum is missing");
  }

  return Object.freeze(
    Object.fromEntries(
      Object.entries(statusType.enum).map(([name, definition]) => [
        name,
        definition.val ?? definition,
      ]),
    ),
  );
}

function createCodeDescriptionIndex(records) {
  const index = new Map();
  for (const record of records) {
    index.set(String(record.code).trim().toUpperCase(), record);
    index.set(String(record.description).trim().toUpperCase(), record);
  }
  return index;
}

function rejectStockLotRequest(
  req,
  status,
  message,
  reason = STRING.LOG_REASONS.VALIDATION_FAILED,
) {
  const isFailure = status >= 500;
  stockLotLogger[isFailure ? "error" : "warn"](
    isFailure
      ? STRING.LOG_MESSAGES.REQUEST_FAILED
      : STRING.LOG_MESSAGES.REQUEST_REJECTED,
    {
      event: isFailure
        ? STRING.LOG_EVENTS.REQUEST_FAILED
        : STRING.LOG_EVENTS.REQUEST_REJECTED,
      operation: req.event || null,
      outcome: isFailure
        ? STRING.LOG_OUTCOMES.FAILURE
        : STRING.LOG_OUTCOMES.DENIED,
      reason,
      status,
      userId: req.user?.id || null,
      referenceNo: req.data?.referenceNo || req.data?.referenceId || null,
    },
  );

  return req.reject(status, message);
}

async function resolveDealerCustomerId(req) {
  const email = String(getJwtClaims(req.user).email ?? "").trim();
  if (!email) {
    return rejectStockLotRequest(
      req,
      401,
      STRING.ERRORS.TOKEN_EMAIL_REQUIRED,
    );
  }

  const emailUsername = getEmailSearchUsername(email);
  if (!emailUsername) {
    return rejectStockLotRequest(
      req,
      400,
      STRING.ERRORS.TOKEN_EMAIL_INVALID,
    );
  }

  const erp = await connectToErp(req);
  const { User_DetailsSet } = erp.entities;
  const userDetails = await erp.run(
    SELECT.from(User_DetailsSet).where({ Email_serach: emailUsername }),
  );

  const customerIds = [
    ...new Set(
      userDetails
        .map(({ User }) => String(User ?? "").trim().replace(/^C1300/i, ""))
        .filter(Boolean),
    ),
  ];

  if (customerIds.length === 0) {
    return rejectStockLotRequest(
      req,
      404,
      STRING.ERRORS.DEALER_CUSTOMER_NOT_FOUND,
      STRING.LOG_REASONS.RESOURCE_NOT_FOUND,
    );
  }
  if (customerIds.length > 1) {
    return rejectStockLotRequest(
      req,
      409,
      STRING.ERRORS.DEALER_CUSTOMER_AMBIGUOUS,
      STRING.LOG_REASONS.VALIDATION_FAILED,
    );
  }

  stockLotLogger.info(STRING.LOG_MESSAGES.DEALER_CUSTOMER_RESOLVED, {
    event: STRING.LOG_EVENTS.DEALER_CUSTOMER_RESOLVED,
    operation: req.event || null,
    outcome: STRING.LOG_OUTCOMES.SUCCESS,
    userId: req.user?.id || null,
    matchCount: customerIds.length,
  });

  return customerIds[0];
}

module.exports = cds.service.impl(async function () {
  this.before("*", (req) => {
    req.erp = String(getErp(req) ?? "")
      .trim()
      .toUpperCase();
  });

  const { salesLot, stockLotItem } = cds.entities;

  const {
    UploadBatches,
    StockLotAuctions,
    StockLotInvitedDealers,
    StockLots,
    StockLotBids,
    StockLotUploadErrors,
    StockLotTypes,
  } = cds.entities("itc.stockbidding");
  const { PaperMachine, SubPacking } = cds.entities("itc.migration");
  const AUCTION_STATUS = getAuctionStatusEnum();
  const STOCK_LOT_STATUS = getStockLotStatusEnum();
  const AUCTION_STATUS_VALUES = Object.freeze(
    Object.values(AUCTION_STATUS),
  );

  const prepareStockLotUpload = async (req) => {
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
      endTime <= startTime ||
      endTime <= Date.now()
    ) {
      return rejectStockLotRequest(
        req,
        400,
        STRING.ERRORS.VALID_BIDDING_TIMES_REQUIRED,
      );
    }

    let normalizedInvitedDealers;
    try {
      normalizedInvitedDealers = normalizeInvitedDealers(invitedDealers);
    } catch (error) {
      return rejectStockLotRequest(
        req,
        400,
        error.message,
        STRING.LOG_REASONS.VALIDATION_FAILED,
      );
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
        return rejectStockLotRequest(
          req,
          400,
          STRING.ERRORS.EXCEL_FILE_EMPTY,
          STRING.LOG_REASONS.FILE_VALIDATION_FAILED,
        );
      }
    } catch (error) {
      return rejectStockLotRequest(
        req,
        400,
        error.message,
        STRING.LOG_REASONS.FILE_VALIDATION_FAILED,
      );
    }

    let erpValidation;
    try {
      erpValidation = await validateERPOrders(rows, req);
    } catch (error) {
      if (error.statusCode === 501) {
        return rejectStockLotRequest(
          req,
          error.statusCode,
          error.message,
          STRING.LOG_REASONS.PROCESSING_FAILED,
        );
      }
      return rejectStockLotRequest(
        req,
        502,
        STRING.ERRORS.SALES_ORDER_LOOKUP_FAILED,
        error.message || STRING.LOG_REASONS.PROCESSING_FAILED,
      );
    }

    let priceSimulation = {
      floorPriceByExcelRow: new Map(),
      errors: [],
    };
    if (erpValidation.errors.length === 0) {
      try {
        priceSimulation = await simulateStockLotPrices(
          rows,
          stockType,
          plant,
          req,
        );
      } catch (error) {
        if (error.statusCode === 501) {
          return rejectStockLotRequest(
            req,
            error.statusCode,
            error.message,
            STRING.LOG_REASONS.PROCESSING_FAILED,
          );
        }
        return rejectStockLotRequest(
          req,
          502,
          STRING.ERRORS.STOCK_LOT_PRICE_LOOKUP_FAILED,
          error.message || STRING.LOG_REASONS.PROCESSING_FAILED,
        );
      }
    }

    for (const row of rows) {
      row.erpCustomerId = erpValidation.customerByOrder.get(
        String(row.orderId ?? "").trim(),
      );
      row.floorPrice = priceSimulation.floorPriceByExcelRow.get(row.excelRow);
    }

    return {
      fileName,
      stockType,
      normalizedInvitedDealers,
      plant,
      startDateTime,
      validityEndDateTime,
      rows,
      erpValidation,
      priceSimulation,
    };
  };

  const validateStockLotUploadRows = async (
    tx,
    rows,
    stockType,
    erpValidation,
    priceSimulation,
  ) => {
    const errors = [...priceSimulation.errors];
    const existingStockLotKeys = await tx.run(
      SELECT.from(StockLots).columns("orderId", "item", "age", "sloc"),
    );
    const duplicateErrors = validateDuplicates(rows, existingStockLotKeys);

    if (duplicateErrors.length > 0) {
      errors.push(...duplicateErrors);
      return { normalizedStockType: normalizeStockType(stockType), errors };
    }

    const normalizedStockType = normalizeStockType(stockType);
    const stockTypeRecord = await tx.run(
      SELECT.one.from(StockLotTypes).where({
        code: normalizedStockType,
        active: true,
      }),
    );
    errors.push(...validateStockRows(rows, stockType, stockTypeRecord));

    const machineValues = rows
      .map((row) => String(row.machine ?? "").trim())
      .filter(Boolean);
    const paperMachines = machineValues.length
      ? await tx.run(SELECT.from(PaperMachine).columns("code", "description"))
      : [];
    const paperMachineByValue = createCodeDescriptionIndex(paperMachines);

    for (const row of rows) {
      const machineValue = String(row.machine ?? "").trim();
      if (!machineValue) {
        row.machineCode = null;
        continue;
      }

      const paperMachine = paperMachineByValue.get(machineValue.toUpperCase());
      if (!paperMachine) {
        errors.push({
          excelRow: row.excelRow,
          fieldName: "machine",
          errorCode: "PAPER_MACHINE_NOT_FOUND",
          message: STRING.ERRORS.PAPER_MACHINE_NOT_FOUND,
          sourceValue: machineValue,
        });
        continue;
      }

      row.machineCode = paperMachine.code;
    }

    const packingValues = rows
      .map((row) => String(row.packing ?? "").trim())
      .filter(Boolean);
    const subPackings = packingValues.length
      ? await tx.run(SELECT.from(SubPacking).columns("code", "description"))
      : [];
    const subPackingByValue = createCodeDescriptionIndex(subPackings);

    for (const row of rows) {
      const packingValue = String(row.packing ?? "").trim();
      if (!packingValue) {
        row.packingCode = null;
        continue;
      }

      const subPacking = subPackingByValue.get(packingValue.toUpperCase());
      if (!subPacking) {
        errors.push({
          excelRow: row.excelRow,
          fieldName: "packing",
          errorCode: "SUB_PACKING_NOT_FOUND",
          message: STRING.ERRORS.SUB_PACKING_NOT_FOUND,
          sourceValue: packingValue,
        });
        continue;
      }

      row.packingCode = subPacking.code;
    }

    errors.push(...erpValidation.errors);
    return { normalizedStockType, errors };
  };

  this.before("DELETE", "StockLotAuctions", async (req) => {
    const referenceNo = String(req.data.referenceNo ?? "").trim();
    if (!referenceNo) {
      return;
    }

    const stockLots = await SELECT.from(StockLots)
      .columns("ID")
      .where({ auction_referenceNo: referenceNo });
    const stockLotIDs = stockLots.map(({ ID }) => ID);
    if (stockLotIDs.length === 0) {
      return;
    }

    await DELETE.from(StockLotBids).where({
      stockLot_ID: { in: stockLotIDs },
    });
  });

  const updateAuctionStatuses = async (tx) => {
    const now = new Date();
    await tx.run(
      UPDATE(StockLotAuctions)
        .set({ status: AUCTION_STATUS.CLOSED })
        .where({
          status: {
            in: [AUCTION_STATUS.UPLOADED, AUCTION_STATUS.OPEN],
          },
          validityEndDateTime: { "<=": now },
        }),
    );
    await tx.run(
      UPDATE(StockLotAuctions)
        .set({ status: AUCTION_STATUS.OPEN })
        .where({
          status: AUCTION_STATUS.UPLOADED,
          startDateTime: { "<=": now },
          validityEndDateTime: { ">": now },
        }),
    );
  };

  cds.once("served", () => {
    cds.spawn(updateAuctionStatuses);
    cds.spawn({ every: 60_000 }, updateAuctionStatuses);
  });

  const getDealerStock = async (referenceNo, customerId, req) => {
    if (!referenceNo || !customerId) {
      return rejectStockLotRequest(
        req,
        400,
        STRING.ERRORS.REFERENCE_AND_CUSTOMER_REQUIRED,
      );
    }

    const invitation = await SELECT.one.from(StockLotInvitedDealers).where({
      auction_referenceNo: referenceNo,
      customerId,
    });

    if (!invitation) {
      return rejectStockLotRequest(
        req,
        404,
        STRING.ERRORS.AUCTION_OR_INVITATION_NOT_FOUND,
        STRING.LOG_REASONS.NOT_INVITED,
      );
    }

    const auction = await SELECT.one.from(StockLotAuctions).where({
      referenceNo,
    });
    if (
      !auction ||
      String(auction.status ?? "").toUpperCase() !== AUCTION_STATUS.OPEN
    ) {
      return rejectStockLotRequest(
        req,
        404,
        STRING.ERRORS.AUCTION_NOT_FOUND,
        STRING.LOG_REASONS.RESOURCE_NOT_FOUND,
      );
    }

    const lots = await SELECT.from(StockLots).where({
      auction_referenceNo: referenceNo,
    });

    const bids = lots.length
      ? await SELECT.from(StockLotBids).where({
          invitedDealer_ID: invitation.ID,
          stockLot_ID: { in: lots.map(({ ID }) => ID) },
        })
      : [];
    const bidsByStockLot = new Map(
      bids.map((bid) => [bid.stockLot_ID, bid]),
    );

    const result = lots.map((lot) => {
      const bid = bidsByStockLot.get(lot.ID);
      return {
        ...formatStockLotForResponse(lot),
        stockType: auction?.stockType_code ?? null,
        bidPrice: bid?.bidPrice ?? null,
        bidQty: bid?.bidQty ?? null,
        deliveryAddress: bid?.deliveryAddress ?? null,
        consignee: bid?.consignee ?? null,
      };
    });
    logStockLotRequestCompleted(req, {
      referenceNo,
      stockLotCount: result.length,
    });
    return result;
  };

  const getOpenAuctionReferences = async (customerId) => {
    let invitations;
    if (customerId) {
      invitations = await SELECT.from(StockLotInvitedDealers)
        .columns("auction_referenceNo")
        .where({ customerId });
    } else {
      invitations = await SELECT.from(StockLotInvitedDealers).columns(
        "auction_referenceNo",
      );
    }

    const referenceNos = [
      ...new Set(
        invitations
          .map(({ auction_referenceNo }) => auction_referenceNo)
          .filter(Boolean),
      ),
    ];
    if (referenceNos.length === 0) {
      return [];
    }

    return SELECT.from(StockLotAuctions)
      .columns("referenceNo")
      .where({
        referenceNo: { in: referenceNos },
        status: {
          in: [AUCTION_STATUS.OPEN, AUCTION_STATUS.UPLOADED],
        }
      });
  };

  // this.on("READ", "StockLots", async (req, next) => {
  //   const roleCollections = getApplicationRoles(req.user);
  //   const hasDealerOnlyRole =
  //     roleCollections.length === 1 &&
  //     roleCollections[0] === "ITC_Dealer_RC";
  //   if (!hasDealerOnlyRole) {
  //     const bidsColumn = {
  //       ref: ["bids"],
  //       expand: [
  //         { ref: ["bidPrice"] },
  //         { ref: ["bidQty"] },
  //         { ref: ["createdAt"] },
  //         { ref: ["createdBy"] },
  //         { ref: ["deliveryAddress"] },
  //         { ref: ["consignee"] },
  //         { ref: ["invitedDealer_ID"] },
  //         { ref: ["modifiedAt"] },
  //         { ref: ["modifiedBy"] },
  //         { ref: ["status"] },
  //         { ref: ["stockLot_ID"] },
  //         {
  //           ref: ["invitedDealer"],
  //           expand: [
  //             { ref: ["ID"] },
  //             { ref: ["auction_referenceNo"] },
  //             { ref: ["createdAt"] },
  //             { ref: ["createdBy"] },
  //             { ref: ["customerId"] },
  //             { ref: ["customerName"] },
  //             { ref: ["modifiedAt"] },
  //             { ref: ["modifiedBy"] },
  //           ],
  //         },
  //       ],
  //     };
  //     const requestedColumns = req.query.SELECT.columns || [{ ref: ["*"] }];
  //     req.query.SELECT.columns = [
  //       ...requestedColumns.filter((column) => column.ref?.[0] !== "bids"),
  //       bidsColumn,
  //     ];
  //     const notApprovedFilter = [
  //       { ref: ["status"] },
  //       "!=",
  //       { val: STOCK_LOT_STATUS.APPROVED },
  //     ];
  //     const existingWhere = req.query.SELECT.where;
  //     req.query.SELECT.where = existingWhere?.length
  //       ? [{ xpr: existingWhere }, "and", ...notApprovedFilter]
  //       : notApprovedFilter;
  //     return next();
  //   }

  //   const customerId = await resolveDealerCustomerId(req);
  //   const invitations = await SELECT.from(StockLotInvitedDealers).where({
  //     customerId,
  //   });
  //   const invitationByReference = new Map(
  //     invitations.map((invitation) => [
  //       invitation.auction_referenceNo,
  //       invitation,
  //     ]),
  //   );
  //   const invitedReferenceNos = [...invitationByReference.keys()].filter(
  //     Boolean,
  //   );
  //   if (invitedReferenceNos.length === 0) {
  //     return [];
  //   }

  //   const invitedReferenceList = invitedReferenceNos.map((referenceNo) => ({
  //     val: referenceNo,
  //   }));
  //   const invitedAuctionFilter = [
  //     { ref: ["auction_referenceNo"] },
  //     "in",
  //     { list: invitedReferenceList },
  //   ];
  //   const existingWhere = req.query.SELECT.where;
  //   req.query.SELECT.where = existingWhere?.length
  //     ? [{ xpr: existingWhere }, "and", ...invitedAuctionFilter]
  //     : invitedAuctionFilter;

  //   const lots = await next();
  //   if (!Array.isArray(lots) || lots.length === 0) {
  //     return lots;
  //   }

  //   const referenceNos = [
  //     ...new Set(
  //       lots
  //         .map(({ auction_referenceNo, auction }) =>
  //           auction_referenceNo ?? auction?.referenceNo,
  //         )
  //         .filter(Boolean),
  //     ),
  //   ];
  //   const lotIDs = lots.map(({ ID }) => ID).filter(Boolean);
  //   const invitationIDs = [
  //     ...new Set(
  //       referenceNos
  //         .map((referenceNo) => invitationByReference.get(referenceNo)?.ID)
  //         .filter(Boolean),
  //     ),
  //   ];
  //   if (lotIDs.length === 0 || invitationIDs.length === 0) {
  //     return [];
  //   }

  //   const [bids, auctions] = await Promise.all([
  //     SELECT.from(StockLotBids).where({
  //       invitedDealer_ID: { in: invitationIDs },
  //       stockLot_ID: { in: lotIDs },
  //     }),
  //     SELECT.from(StockLotAuctions)
  //       .columns("referenceNo", "stockType_code")
  //       .where({ referenceNo: { in: referenceNos } }),
  //   ]);
  //   const bidByStockLot = new Map(
  //     bids.map((bid) => [bid.stockLot_ID, bid]),
  //   );
  //   const stockTypeByReference = new Map(
  //     auctions.map((auction) => [
  //       auction.referenceNo,
  //       auction.stockType_code,
  //     ]),
  //   );

  //   return lots.map((lot) => {
  //     const referenceNo =
  //       lot.auction_referenceNo ?? lot.auction?.referenceNo;
  //     const bid = bidByStockLot.get(lot.ID);
  //     const dealerLot = formatStockLotForResponse(lot);
  //     delete dealerLot.floorPrice;
  //     delete dealerLot.bids;
  //     delete dealerLot.auction;
  //     delete dealerLot.uploadBatch;
  //     delete dealerLot.submittedDealers;

  //     return {
  //       ...dealerLot,
  //       stockType: stockTypeByReference.get(referenceNo) ?? null,
  //       bidPrice: bid?.bidPrice ?? null,
  //       bidQty: bid?.bidQty ?? null,
  //       deliveryAddress: bid?.deliveryAddress ?? null,
  //       consignee: bid?.consignee ?? null,
  //     };
  //   });
  // });

  this.on(STRING.EVENTS.GET_OPEN_AUCTION_REFERENCE, async (req) => {
    const customerId = String(req.data.customerId ?? "").trim();
    const references = await getOpenAuctionReferences(customerId);
    logStockLotRequestCompleted(req, { referenceCount: references.length });
    return references;
  });

  this.on(
    STRING.EVENTS.GET_OPEN_AUCTION_REFERENCES_FOR_DEALER,
    async (req) => {
      const customerId = await resolveDealerCustomerId(req);
      const references = await getOpenAuctionReferences(customerId);
      logStockLotRequestCompleted(req, {
        referenceCount: references.length,
      });
      return references;
    },
  );

  this.on(STRING.EVENTS.GET_STOCK_DASHBOARD, async (req) => {
    const bidCount = await SELECT.one.from(StockLotBids).columns({
      func: "count",
      args: [{ ref: ["invitedDealer_ID"] }],
      as: "count",
    }); //  SELECT COUNT(invitedDealer_ID) AS count FROM StockLotBids;

    const invitationCounts = await SELECT.from(StockLotInvitedDealers)
      .columns(
        { ref: ["auction_referenceNo"] },
        {
          func: "count",
          args: [{ ref: ["ID"] }],
          as: "count",
        },
      )
      .groupBy("auction_referenceNo"); //SELECT auction_referenceNo, COUNT(ID) AS count FROM StockLotInvitedDealers GROUP BY auction_referenceNo;

    const auctions = await SELECT.from(StockLotAuctions).columns(
      "referenceNo",
      "uploadedAt",
      "startDateTime",
      "validityEndDateTime",
      "bidsReceived",
      "status",
    );

    auctions.sort(
      (left, right) =>
        new Date(right.uploadedAt).getTime() -
        new Date(left.uploadedAt).getTime(),
    );

    const invitedCountsByAuction = new Map(
      invitationCounts.map((row) => [
        row.auction_referenceNo,
        Number(row.count),
      ]),
    );
    const countsByStatus = new Map();
    for (const auction of auctions) {
      const status = auction.status || "UNKNOWN";
      countsByStatus.set(status, (countsByStatus.get(status) || 0) + 1);
    }

    const dashboard = {
      totalBiddings: Number(bidCount?.count || 0),
      openForBidding: countsByStatus.get(AUCTION_STATUS.OPEN) || 0,
      uploadedAuctions: countsByStatus.get(AUCTION_STATUS.UPLOADED) || 0,
      closedAuctions: countsByStatus.get(AUCTION_STATUS.CLOSED) || 0,
      statusCounts: [...countsByStatus]
        .map(([status, count]) => ({ status, count }))
        .sort((left, right) => left.status.localeCompare(right.status)),
      auctions: auctions.map((auction) => ({
        referenceNo: auction.referenceNo,
        uploadedAt: auction.uploadedAt,
        startDateTime: auction.startDateTime,
        validityEndDateTime: auction.validityEndDateTime,
        stockType: auction.stockType_code ?? null,
        invitedDealersCount:
          invitedCountsByAuction.get(auction.referenceNo) || 0,
        bidsReceived: Number(auction.bidsReceived || 0),
        status: auction.status,
      })),
    };
    logStockLotRequestCompleted(req, {
      auctionCount: dashboard.auctions.length,
      totalBiddings: dashboard.totalBiddings,
    });
    return dashboard;
  });

  this.on("getAuctionStockLotDetails", async (req) => {
    const referenceNo = String(req.data.referenceNo ?? "").trim();
    if (!referenceNo) {
      return rejectStockLotRequest(
        req,
        400,
        STRING.ERRORS.REFERENCE_NUMBER_REQUIRED,
      );
    }

    const auction = await SELECT.one.from(StockLotAuctions).where({
      referenceNo,
    });
    if (!auction) {
      return rejectStockLotRequest(
        req,
        404,
        STRING.ERRORS.AUCTION_NOT_FOUND,
        STRING.LOG_REASONS.RESOURCE_NOT_FOUND,
      );
    }

    const [stockLots, invitationCount] = await Promise.all([
      SELECT.from(StockLots).where({ auction_referenceNo: referenceNo }),
      SELECT.one
        .from(StockLotInvitedDealers)
        .columns({
          func: "count",
          args: [{ ref: ["ID"] }],
          as: "count",
        })
        .where({ auction_referenceNo: referenceNo }),
    ]);

    const stockLotIds = stockLots.map(({ ID }) => ID);
    const bidCount = stockLotIds.length
      ? await SELECT.one
          .from(StockLotBids)
          .columns({
            func: "count",
            args: [{ ref: ["stockLot_ID"] }],
            as: "count",
          })
          .where({ stockLot_ID: { in: stockLotIds } })
      : null;

    const result = {
      referenceNo: auction.referenceNo,
      status: auction.status,
      totalInvitedDealers: Number(invitationCount?.count || 0),
      totalBidsReceived: Number(bidCount?.count || 0),
      stockType: auction.stockType_code ?? null,
      stockLots: stockLots.map(formatStockLotForResponse),
    };
    logStockLotRequestCompleted(req, {
      referenceNo,
      stockLotCount: result.stockLots.length,
      totalBidsReceived: result.totalBidsReceived,
    });
    return result;
  });

  this.on(STRING.EVENTS.GET_SLOT_AUCTION, async (req) => {
    const referenceNo = String(req.data.referenceNo ?? "").trim();
    const customerId = String(req.data.customerId ?? "").trim();

    return getDealerStock(referenceNo, customerId, req);
  });

  this.on(STRING.EVENTS.GET_STOCK_LOT_FOR_DEALER, async (req) => {
    const referenceId = String(req.data.referenceNo ?? "").trim();
    if (!referenceId) {
      return rejectStockLotRequest(
        req,
        400,
        STRING.ERRORS.REFERENCE_ID_REQUIRED,
      );
    }

    const customerId = await resolveDealerCustomerId(req);
    return getDealerStock(referenceId, customerId, req);
  });

  this.on(STRING.EVENTS.GET_AUCTION_BIDS, async (req) => {
    const referenceNo = String(req.data.referenceNo ?? "").trim();
    const customerId = String(req.data.customerId ?? "").trim();

    if (!referenceNo) {
      return rejectStockLotRequest(
        req,
        400,
        STRING.ERRORS.REFERENCE_NUMBER_REQUIRED,
      );
    }

    const auction = await SELECT.one.from(StockLotAuctions).where({
      referenceNo,
    });
    if (!auction) {
      return rejectStockLotRequest(
        req,
        404,
        STRING.ERRORS.AUCTION_NOT_FOUND,
        STRING.LOG_REASONS.RESOURCE_NOT_FOUND,
      );
    }

    const allLots = await SELECT.from(StockLots).where({
      auction_referenceNo: referenceNo,
    });
    const lots = allLots.filter(
      ({ status }) =>
        String(status ?? "").toUpperCase() !== STOCK_LOT_STATUS.APPROVED,
    );
    const allStockLotIDs = allLots.map(({ ID }) => ID);
    const stockLotIDs = lots.map(({ ID }) => ID);

    const [invitations, invitedDealerCount] = await Promise.all([
      SELECT.from(StockLotInvitedDealers).where({
        auction_referenceNo: referenceNo,
        ...(customerId ? { customerId } : {}),
      }),
      SELECT.one
        .from(StockLotInvitedDealers)
        .columns({
          func: "count",
          args: [{ ref: ["ID"] }],
          as: "count",
        })
        .where({ auction_referenceNo: referenceNo }),
    ]);

    const invitationById = new Map(
      invitations.map((invitation) => [invitation.ID, invitation]),
    );
    const invitationIds = invitations.map(({ ID }) => ID);
    const bids =
      stockLotIDs.length && invitationIds.length
        ? await SELECT.from(StockLotBids).where({
            stockLot_ID: { in: stockLotIDs },
            invitedDealer_ID: { in: invitationIds },
          })
        : [];

    const totalBidCount = allStockLotIDs.length
      ? await SELECT.one
          .from(StockLotBids)
          .columns({
            func: "count",
            args: [{ ref: ["stockLot_ID"] }],
            as: "count",
          })
          .where({ stockLot_ID: { in: allStockLotIDs } })
      : null;
    const lotById = new Map(lots.map((lot) => [lot.ID, lot]));
    const bidsByCustomer = new Map();
    for (const bid of bids) {
      const invitation = invitationById.get(bid.invitedDealer_ID);
      const customerKey = invitation?.customerId ?? bid.invitedDealer_ID;
      if (!bidsByCustomer.has(customerKey)) {
        bidsByCustomer.set(customerKey, {
          customerId: invitation?.customerId ?? null,
          customerName: invitation?.customerName ?? null,
          lots: [],
        });
      }

      bidsByCustomer.get(customerKey).lots.push({
        ...formatStockLotForResponse(lotById.get(bid.stockLot_ID)),
        bidPrice: bid.bidPrice,
        bidQty: bid.bidQty,
        deliveryAddress: bid.deliveryAddress,
        consignee: bid.consignee ?? null,
        bidStatus: bid.status || "SUBMITTED",
        bidCreatedAt: bid.createdAt,
        bidModifiedAt: bid.modifiedAt,
      });
    }

    const result = {
      bids: [...bidsByCustomer.values()],
      totalInvitedDealers: Number(invitedDealerCount?.count || 0),
      totalBidsReceived: Number(totalBidCount?.count || 0),
      status: auction.status,
      stockType: auction.stockType_code ?? null,
      validityEndDateTime: auction.validityEndDateTime,
    };
    logStockLotRequestCompleted(req, {
      referenceNo,
      invitedDealerCount: result.totalInvitedDealers,
      totalBidsReceived: result.totalBidsReceived,
    });
    return result;
  });

  this.on(STRING.EVENTS.APPROVE_BID, async (req) => {
    const referenceNo = String(req.data.referenceNo ?? "").trim();
    const customerId = String(req.data.customerId ?? "").trim();
    const stockLotID = String(req.data.stockLotID ?? "").trim();

    if (!referenceNo || !customerId || !stockLotID) {
      return rejectStockLotRequest(
        req,
        400,
        STRING.ERRORS.REFERENCE_CUSTOMER_AND_STOCK_LOT_REQUIRED,
      );
    }

    const approval = await cds.tx(async (tx) => {
      const invitation = await tx.run(
        SELECT.one.from(StockLotInvitedDealers).where({
          auction_referenceNo: referenceNo,
          customerId,
        }),
      );
      if (!invitation) {
        return rejectStockLotRequest(
          req,
          404,
          STRING.ERRORS.CUSTOMER_NOT_INVITED,
          STRING.LOG_REASONS.NOT_INVITED,
        );
      }

      const stockLot = await tx.run(
        SELECT.one.from(StockLots).where({
          ID: stockLotID,
          auction_referenceNo: referenceNo,
        }),
      );
      if (!stockLot) {
        return rejectStockLotRequest(
          req,
          404,
          STRING.ERRORS.STOCK_LOT_NOT_FOUND,
          STRING.LOG_REASONS.RESOURCE_NOT_FOUND,
        );
      }

      const bidKey = {
        invitedDealer_ID: invitation.ID,
        stockLot_ID: stockLotID,
      };
      const bid = await tx.run(SELECT.one.from(StockLotBids).where(bidKey));
      if (!bid) {
        return rejectStockLotRequest(
          req,
          404,
          STRING.ERRORS.BID_NOT_FOUND,
          STRING.LOG_REASONS.RESOURCE_NOT_FOUND,
        );
      }

      await tx.run(
        UPDATE(StockLotBids).set({ status: "APPROVED" }).where(bidKey),
      );
      await tx.run(
        UPDATE(StockLots)
          .set({ status: STOCK_LOT_STATUS.APPROVED })
          .where({ ID: stockLotID }),
      );

      return {
        result: {
          referenceNo,
          customerId,
          stockLotID,
          status: "APPROVED",
        },
        emailDetails: {
          to: invitation.customerEmail,
          dealerName: invitation.customerName,
          lotNumber: stockLot.lotNumber,
          referenceNo,
          bidPrice: bid.bidPrice,
          approvedAt: new Date(),
        },
      };
    });

    let emailSent = true;
    try {
      await StockLotEmailUtil.sendBidApprovedEmail(approval.emailDetails);
    } catch (error) {
      emailSent = false;
      const rootCause = error?.rootCause ?? error?.cause ?? null;
      stockLotLogger.error(STRING.LOG_MESSAGES.BID_APPROVAL_EMAIL_FAILED, {
        event: STRING.LOG_EVENTS.BID_APPROVAL_EMAIL_FAILED,
        outcome: STRING.LOG_OUTCOMES.FAILURE,
        referenceNo,
        stockLotID,
        reason: "EMAIL_NOTIFICATION_FAILED",
        errorName: error?.name ?? typeof error,
        errorCode: error?.code ?? null,
        errorMessage: error?.message ?? String(error),
        causeName: rootCause?.name ?? null,
        causeMessage: rootCause?.message ?? null,
      });
    }

    stockLotLogger.info(STRING.LOG_MESSAGES.BID_APPROVAL_COMPLETED, {
      event: STRING.LOG_EVENTS.BID_APPROVAL_COMPLETED,
      outcome: STRING.LOG_OUTCOMES.SUCCESS,
      userId: req.user?.id || null,
      referenceNo,
      stockLotID,
      emailSent,
    });

    return { ...approval.result, emailSent };
  });

  const submitBid = async (
    req,
    referenceNo,
    customerId,
    bids,
    submissionSource = "DIRECT",
  ) => {
    if (!Array.isArray(bids) || bids.length === 0) {
      return rejectStockLotRequest(
        req,
        400,
        STRING.ERRORS.AT_LEAST_ONE_BID_REQUIRED,
      );
    }

    const normalizedBids = [];
    const seenStockLotIDs = new Set();
    for (let index = 0; index < bids.length; index += 1) {
      const bid = bids[index];
      const stockLotID = String(bid?.stockLotID ?? "").trim();
      const bidPrice = Number(bid?.bidPrice);
      const bidQty = Number(bid?.bidQty);
      const deliveryAddress = String(bid?.deliveryAddress ?? "").trim();
      const consignee = String(bid?.consignee ?? "").trim() || null;

      if (!stockLotID) {
        return rejectStockLotRequest(
          req,
          400,
          formatStockLotMessage(STRING.ERRORS.BID_STOCK_LOT_ID_REQUIRED, {
            index: index + 1,
          }),
        );
      }
      if (seenStockLotIDs.has(stockLotID)) {
        return rejectStockLotRequest(
          req,
          400,
          formatStockLotMessage(STRING.ERRORS.DUPLICATE_BID_STOCK_LOT, {
            stockLotID,
          }),
        );
      }
      if (!Number.isFinite(bidPrice) || bidPrice <= 0) {
        return rejectStockLotRequest(
          req,
          400,
          formatStockLotMessage(STRING.ERRORS.BID_PRICE_MUST_BE_POSITIVE, {
            index: index + 1,
          }),
        );
      }

    
      if (!Number.isFinite(bidQty) || bidQty <= 0) {
        return rejectStockLotRequest(
          req,
          400,
          formatStockLotMessage(STRING.ERRORS.BID_QUANTITY_MUST_BE_POSITIVE, {
            index: index + 1,
          }),
        );
      }
      if (!deliveryAddress) {
        return rejectStockLotRequest(
          req,
          400,
          formatStockLotMessage(STRING.ERRORS.BID_DELIVERY_ADDRESS_REQUIRED, {
            index: index + 1,
          }),
        );
      }

      seenStockLotIDs.add(stockLotID);
      normalizedBids.push({
        stockLotID,
        bidPrice,
        bidQty,
        deliveryAddress,
        consignee,
      });
    }

    const submission = await cds.tx(async (tx) => {
      const auction = await tx.run(
        SELECT.one.from(StockLotAuctions).where({ referenceNo: referenceNo }),
      );
      const invitation = await tx.run(
        SELECT.one.from(StockLotInvitedDealers).where({
          auction_referenceNo: referenceNo,
          customerId,
        }).forUpdate(),
      );

      if (!auction || !invitation) {
        return rejectStockLotRequest(
          req,
          404,
          STRING.ERRORS.AUCTION_OR_INVITATION_NOT_FOUND,
          STRING.LOG_REASONS.NOT_INVITED,
        );
      }

      const now = Date.now();
      const biddingPeriodEnded =
        auction.status === AUCTION_STATUS.CLOSED ||
        (auction.validityEndDateTime &&
          new Date(auction.validityEndDateTime).getTime() <= now);
      if (biddingPeriodEnded) {
        await tx.run(
          UPDATE(StockLotAuctions)
            .set({ status: AUCTION_STATUS.CLOSED })
            .where({ referenceNo }),
        );
        return { biddingPeriodClosed: true };
      }

      const startTime =
        auction.startDateTime == null
          ? NaN
          : new Date(auction.startDateTime).getTime();
      if (
        auction.status !== AUCTION_STATUS.OPEN ||
        !Number.isFinite(startTime) ||
        startTime > now
      ) {
        return rejectStockLotRequest(
          req,
          409,
          STRING.ERRORS.BIDDING_PERIOD_NOT_OPEN,
          STRING.LOG_REASONS.AUCTION_NOT_OPEN,
        );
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
          return rejectStockLotRequest(
            req,
            404,
            formatStockLotMessage(STRING.ERRORS.BID_STOCK_LOT_NOT_FOUND, {
              stockLotID: bid.stockLotID,
            }),
            STRING.LOG_REASONS.RESOURCE_NOT_FOUND,
          );
        }
        if (
          stockLot.floorPrice === null ||
          stockLot.floorPrice === undefined ||
          stockLot.floorPrice === ""
        ) {
          return rejectStockLotRequest(
            req,
            400,
            formatStockLotMessage(
              STRING.ERRORS.STOCK_LOT_FLOOR_PRICE_MISSING,
              { stockLotID: bid.stockLotID },
            ),
          );
        }

        const floorPrice = Number(stockLot.floorPrice);
        if (!Number.isFinite(floorPrice)) {
          return rejectStockLotRequest(
            req,
            400,
            formatStockLotMessage(
              STRING.ERRORS.STOCK_LOT_FLOOR_PRICE_INVALID,
              { stockLotID: bid.stockLotID },
            ),
          );
        }
        if (bid.bidPrice <= floorPrice) {
          return rejectStockLotRequest(
            req,
            400,
            formatStockLotMessage(
              STRING.ERRORS.BID_PRICE_MUST_EXCEED_FLOOR,
              { stockLotID: bid.stockLotID },
            ),
          );
        }

        if (stockLot.aval_qty == null) {
          return rejectStockLotRequest(
            req,
            400,
            formatStockLotMessage(STRING.ERRORS.STOCK_LOT_QUANTITY_MISSING, {
              stockLotID: bid.stockLotID,
            }),
          );
        }

        const availableQty = Number(stockLot.aval_qty);
        if (!Number.isFinite(availableQty)) {
          return rejectStockLotRequest(
            req,
            400,
            formatStockLotMessage(STRING.ERRORS.STOCK_LOT_QUANTITY_INVALID, {
              stockLotID: bid.stockLotID,
            }),
          );
        }
        if (bid.bidQty > availableQty) {
          return rejectStockLotRequest(
            req,
            400,
            formatStockLotMessage(
              STRING.ERRORS.BID_QUANTITY_EXCEEDS_AVAILABLE,
              { stockLotID: bid.stockLotID },
            ),
          );
        }
      }

      const dealerAlreadySubmitted = await tx.run(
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
        if (existingBid) {
          return rejectStockLotRequest(
            req,
            409,
            formatStockLotMessage(STRING.ERRORS.BID_ALREADY_SUBMITTED, {
              stockLotID: bid.stockLotID,
            }),
          );
        }

        const bidValues = {
          bidPrice: bid.bidPrice,
          bidQty: bid.bidQty,
          deliveryAddress: bid.deliveryAddress,
          consignee: bid.consignee,
          status: "SUBMITTED",
        };

        await tx.run(
          INSERT.into(StockLotBids).entries({
            ...bidKey,
            ...bidValues,
          }),
        );

        await tx.run(
          UPDATE(StockLots)
            .set({ status: STOCK_LOT_STATUS.IN_PROGRESS })
            .where({ ID: bid.stockLotID }),
        );

        results.push({
          stockLotID: bid.stockLotID,
          ...bidValues,
          status: "SUBMITTED",
        });
      }

      if (!dealerAlreadySubmitted) {
        await tx.run(
          UPDATE(StockLotAuctions)
            .set({ bidsReceived: Number(auction.bidsReceived || 0) + 1 })
            .where({ referenceNo }),
        );
      }

      return {
        referenceNo,
        bidsReceived:
          Number(auction.bidsReceived || 0) + (dealerAlreadySubmitted ? 0 : 1),
        results,
      };
    });

    if (submission.biddingPeriodClosed) {
      return rejectStockLotRequest(
        req,
        409,
        STRING.ERRORS.BIDDING_PERIOD_CLOSED,
        STRING.LOG_REASONS.BID_PERIOD_CLOSED,
      );
    }

    stockLotLogger.info(STRING.LOG_MESSAGES.BID_SUBMISSION_COMPLETED, {
      event: STRING.LOG_EVENTS.BID_SUBMISSION_COMPLETED,
      outcome: STRING.LOG_OUTCOMES.SUCCESS,
      userId: req.user?.id || null,
      referenceNo,
      bidCount: normalizedBids.length,
      submissionSource,
    });

    return submission;
  };

  this.on(STRING.EVENTS.SUBMIT_BID, async (req) => {
    const referenceNo = String(req.data.referenceNo ?? "").trim();
    if (!referenceNo) {
      return rejectStockLotRequest(
        req,
        400,
        STRING.ERRORS.REFERENCE_NUMBER_REQUIRED,
      );
    }

    const customerId = await resolveDealerCustomerId(req);
    return submitBid(req, referenceNo, customerId, req.data.bids);
  });

  this.on(STRING.EVENTS.EXPORT_STOCK_LOT_BID, async (req) => {
    const referenceNo = String(req.data.referenceNo ?? "").trim();

    if (!referenceNo) {
      return rejectStockLotRequest(
        req,
        400,
        STRING.ERRORS.REFERENCE_NUMBER_REQUIRED,
      );
    }
    const customerId = await resolveDealerCustomerId(req);

    const invitation = await SELECT.one.from(StockLotInvitedDealers).where({
      auction_referenceNo: referenceNo,
      customerId,
    });
    if (!invitation) {
      return rejectStockLotRequest(
        req,
        404,
        STRING.ERRORS.AUCTION_OR_INVITATION_NOT_FOUND,
        STRING.LOG_REASONS.NOT_INVITED,
      );
    }

    const lots = await SELECT.from(StockLots).where({
      auction_referenceNo: referenceNo,
    });

    const existingBids = await SELECT.from(StockLotBids).where({
      invitedDealer_ID: invitation.ID,
    });
    const buffer = await createBidWorkbook(lots, existingBids);

    stockLotLogger.info(STRING.LOG_MESSAGES.BID_WORKBOOK_EXPORTED, {
      event: STRING.LOG_EVENTS.BID_WORKBOOK_EXPORTED,
      outcome: STRING.LOG_OUTCOMES.SUCCESS,
      userId: req.user?.id || null,
      referenceNo,
    });

    return Buffer.from(buffer);
  });

  this.on("downloadStockLotUploadTemplate", async (req) => {
    const buffer = await createStockLotUploadTemplate();
    const res = req.http.res;

    logStockLotRequestCompleted(req, { template: "stock-lot-upload" });
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="Stock_Lot_Upload_Template.xlsx"',
    );

    res.status(200).send(Buffer.from(buffer));
  });

  this.on(STRING.EVENTS.DOWNLOAD_STOCK_LOTS, async (req) => {
    const referenceNo = String(req.data.referenceNo ?? "").trim();
    const plant = String(req.data.plant ?? "").trim();
    const packing = String(req.data.packing ?? "").trim();
    const paperMachine = String(req.data.paperMachine ?? "").trim();
    const customerId = String(req.data.customerId ?? "").trim();
    const status = String(req.data.status ?? "")
      .trim()
      .toUpperCase();

    if (!referenceNo) {
      return rejectStockLotRequest(
        req,
        400,
        STRING.ERRORS.REFERENCE_NUMBER_REQUIRED,
      );
    }

    if (status && !AUCTION_STATUS_VALUES.includes(status)) {
      return rejectStockLotRequest(
        req,
        400,
        STRING.ERRORS.INVALID_AUCTION_STATUS,
      );
    }

    const auction = await SELECT.one.from(StockLotAuctions).where({
      referenceNo,
    });
    if (!auction) {
      return rejectStockLotRequest(
        req,
        404,
        STRING.ERRORS.AUCTION_NOT_FOUND,
        STRING.LOG_REASONS.RESOURCE_NOT_FOUND,
      );
    }

    let invitation = null;
    if (customerId) {
      invitation = await SELECT.one
        .from(StockLotInvitedDealers)
        .where({ auction_referenceNo: referenceNo, customerId });
      if (!invitation) {
        return rejectStockLotRequest(
          req,
          404,
          STRING.ERRORS.AUCTION_OR_INVITATION_NOT_FOUND,
          STRING.LOG_REASONS.NOT_INVITED,
        );
      }
    }

    const matchesStatus =
      !status || String(auction.status ?? "").toUpperCase() === status;
    const lotFilters = { auction_referenceNo: referenceNo };
    if (plant) {
      lotFilters.plant = plant;
    }
    if (packing) {
      lotFilters.packing_code = packing;
    }
    if (paperMachine) {
      lotFilters.machine_code = paperMachine;
    }

    const lots = matchesStatus
      ? await SELECT.from(StockLots).where(lotFilters)
      : [];
    const bids =
      invitation && lots.length
        ? await SELECT.from(StockLotBids).where({
            invitedDealer_ID: invitation.ID,
            stockLot_ID: { in: lots.map(({ ID }) => ID) },
          })
        : [];
    const buffer = await createStockLotsWorkbook(
      lots,
      auction,
      invitation,
      bids,
    );
    const safeReferenceNo = referenceNo.replace(/[^A-Za-z0-9_-]/g, "_");
    const fileName = `Stock_Lots_${safeReferenceNo}.xlsx`;
    const res = req.http.res;

    stockLotLogger.info(STRING.LOG_MESSAGES.STOCK_LOTS_DOWNLOADED, {
      event: STRING.LOG_EVENTS.STOCK_LOTS_DOWNLOADED,
      outcome: STRING.LOG_OUTCOMES.SUCCESS,
      userId: req.user?.id || null,
      referenceNo,
      plant: plant || null,
      packing: packing || null,
      paperMachine: paperMachine || null,
      customerIdProvided: Boolean(customerId),
      status: status || null,
      exportedLotCount: lots.length,
    });

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);

    res.status(200).send(Buffer.from(buffer));
  });

  this.on(STRING.EVENTS.IMPORT_STOCK_LOT_BID, async (req) => {
    const referenceNo = String(req.data.referenceNo ?? "").trim();
    if (!referenceNo) {
      return rejectStockLotRequest(
        req,
        400,
        STRING.ERRORS.REFERENCE_NUMBER_REQUIRED,
      );
    }

    let bids;

    try {
      const workbook = validateAndReadExcel(req.data.file);
      bids = parseBidWorkbook(workbook);
    } catch (error) {
      return rejectStockLotRequest(
        req,
        400,
        error.message,
        STRING.LOG_REASONS.FILE_VALIDATION_FAILED,
      );
    }

    const customerId = await resolveDealerCustomerId(req);
    return submitBid(req, referenceNo, customerId, bids, "WORKBOOK_IMPORT");
  });

  this.on(STRING.EVENTS.PREVIEW_STOCK_LOT_UPLOAD, async (req) => {
    const prepared = await prepareStockLotUpload(req);
    const validation = await cds.tx((tx) =>
      validateStockLotUploadRows(
        tx,
        prepared.rows,
        prepared.stockType,
        prepared.erpValidation,
        prepared.priceSimulation,
      ),
    );
    const errors = formatUploadValidationErrors(validation.errors);
    const isValid = errors.length === 0;
    const rejectedRows = countRejectedUploadRows(errors);
    logStockLotRequestCompleted(req, {
      validationStatus: isValid ? "READY_TO_SAVE" : "VALIDATION_FAILED",
      totalRows: prepared.rows.length,
      rejectedRows,
      errorCount: errors.length,
    });

    return {
      status: isValid ? "READY_TO_SAVE" : "VALIDATION_FAILED",
      totalRows: prepared.rows.length,
      acceptedRows: isValid ? prepared.rows.length : 0,
      rejectedRows,
      message: summarizeUploadErrors(
        errors,
        isValid
          ? STRING.ERRORS.STOCK_LOT_UPLOAD_READY_TO_SAVE
          : STRING.ERRORS.STOCK_LOT_UPLOAD_VALIDATION_FAILED,
      ),
      errors,
      fileName: prepared.fileName || "stock-lot-upload.xlsx",
      stockType: validation.normalizedStockType,
      plant: prepared.plant,
      startDateTime: prepared.startDateTime,
      validityEndDateTime: prepared.validityEndDateTime,
      invitedDealers: prepared.normalizedInvitedDealers,
      stockLots: toStockLotUploadPreviewRows(prepared.rows),
    };
  });

  this.on(STRING.EVENTS.UPLOAD_STOCK_LOT, async (req) => {
    const prepared = await prepareStockLotUpload(req);
    const {
      fileName,
      stockType,
      normalizedInvitedDealers,
      plant,
      startDateTime,
      validityEndDateTime,
      rows,
      erpValidation,
      priceSimulation,
    } = prepared;

    // --------------------------------------------------
    // 2. Create upload batch and perform validations
    // --------------------------------------------------

    const batchID = randomUUID();
    const uploadedAt = new Date();
    const uploadedBy = req.user?.id || "UNKNOWN";

    const uploadResult = await cds.tx(async (tx) => {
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

      const { normalizedStockType, errors } = await validateStockLotUploadRows(
        tx,
        rows,
        stockType,
        erpValidation,
        priceSimulation,
      );

      // --------------------------------------------------
      // 5. Stop if any validation errors exist
      // --------------------------------------------------

      if (errors.length > 0) {
        return await saveFailedBatch(
          tx,
          batchID,
          rows.length,
          errors,
          STRING.ERRORS.STOCK_LOT_UPLOAD_VALIDATION_FAILED,
        );
      }

      // --------------------------------------------------
      // 6. Generate lot numbers
      // --------------------------------------------------

      const stockLotEntries = [];
      const referenceNo = generateReferenceNo(uploadedAt);

      try {
        for (const row of rows) {
          const lotNumber = await generateLotNumber(tx, row);

          stockLotEntries.push({
            ID: randomUUID(),

            lotNumber,
            status: STOCK_LOT_STATUS.OPEN,

            uploadBatch_ID: batchID,

            machine_code: row.machineCode,

            sloc: row.sloc,

            category: row.category,

            orderId: row.orderId,

            item: row.item,

            materialNo: row.materialNo,

            type_code: row.type_code,

            packing_code: row.packingCode,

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

            stockClass: row.stockClass,

            aval_qty: row.aval_qty,

            grood_wt: row.grood_wt,

            sto_no: row.sto_no,

            plant: row.plant,
            floorPrice: row.floorPrice,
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
          STRING.ERRORS.STOCK_LOT_NUMBER_GENERATION_FAILED,
        );
      }

      // --------------------------------------------------
      // 7. Save all stock lots
      // --------------------------------------------------

      await tx.run(
        INSERT.into(StockLotAuctions).entries({
          referenceNo,
          uploadedAt,
          startDateTime,
          validityEndDateTime,
          bidsReceived: 0,
          status: AUCTION_STATUS.OPEN,
          stockType_code: normalizedStockType,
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
            customerEmail: dealer.customerEmail,
          })),
        ),
      );

      await tx.run(INSERT.into(StockLots).entries(stockLotEntries));

      // --------------------------------------------------
      // 8. Update batch as successful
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
      // 9. Return success response
      // --------------------------------------------------

      return {
        uploadBatchID: batchID,
        status: "COMPLETED",
        totalRows: rows.length,
        acceptedRows: stockLotEntries.length,
        rejectedRows: 0,
        message: STRING.ERRORS.STOCK_LOTS_UPLOADED,
        errors: [],
        referenceNo,
      };
    });

    if (uploadResult.status === "COMPLETED") {
      stockLotLogger.info(STRING.LOG_MESSAGES.UPLOAD_COMPLETED, {
        event: STRING.LOG_EVENTS.UPLOAD_COMPLETED,
        outcome: STRING.LOG_OUTCOMES.SUCCESS,
        userId: uploadedBy,
        uploadBatchID: batchID,
        referenceNo: uploadResult.referenceNo,
        totalRows: rows.length,
      });
    }

    return uploadResult;

    // --------------------------------------------------
    // Helper: Save validation failures
    // --------------------------------------------------

    async function saveFailedBatch(tx, batchID, totalRows, errors, message) {
      const validationErrors = formatUploadValidationErrors(errors);
      const errorEntries = validationErrors.map((error) => ({
        ...error,
        ID: randomUUID(),
        uploadBatch_ID: batchID,
      }));
      const responseMessage = summarizeUploadErrors(
        validationErrors,
        message,
      );

      if (errorEntries.length > 0) {
        await tx.run(INSERT.into(StockLotUploadErrors).entries(errorEntries));
      }

      const rejectedRows = countRejectedUploadRows(errors);

      stockLotLogger.warn(STRING.LOG_MESSAGES.UPLOAD_VALIDATION_FAILED, {
        event: STRING.LOG_EVENTS.UPLOAD_VALIDATION_FAILED,
        outcome: STRING.LOG_OUTCOMES.FAILURE,
        reason: STRING.LOG_REASONS.UPLOAD_VALIDATION_FAILED,
        userId: uploadedBy,
        uploadBatchID: batchID,
        totalRows,
        rejectedRows,
        errorCount: errors.length,
      });

      await tx.run(
        UPDATE(UploadBatches)
          .set({
            status: "VALIDATION_FAILED",
            acceptedRows: 0,
            rejectedRows,
            errorMessage: responseMessage,
          })
          .where({ ID: batchID }),
      );

      return {
        uploadBatchID: batchID,
        status: "VALIDATION_FAILED",
        totalRows,
        acceptedRows: 0,
        rejectedRows,
        message: responseMessage,
        errors: validationErrors,
      };
    }
  });
});
