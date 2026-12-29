const cds = require("@sap/cds");
const express = require("express");
const multipartUpload = require("../middleware/multipart-upload");
const { formatStockLotError } = require("./stock-lot-errors");
const STRING = require("../utils/constants/stocklot-strings");
const { getLogger } = require("../lib/logging/logger");
const {
  createStockLotUploadTemplate,
} = require("../services/stock-lot/lib/workbooks");

const router = express.Router();
const stockLotLogger = getLogger(STRING.LOG_MODULES.STOCK_LOT);

function logRouteRejection(req, status, reason) {
  stockLotLogger.warn(STRING.LOG_MESSAGES.REQUEST_REJECTED, {
    event: STRING.LOG_EVENTS.REQUEST_REJECTED,
    operation: req.path,
    outcome: STRING.LOG_OUTCOMES.DENIED,
    reason,
    status,
    userId: req.user?.id || null,
  });
}

function findUploadedFile(req) {
  const files = Array.isArray(req.files) ? req.files : [];
  return files.find((uploadedFile) => uploadedFile.fieldname === "file");
}

function stockLotUploadHandler(event) {
  return async (req, res, next) => {
    const file = findUploadedFile(req);
    if (!file) {
      logRouteRejection(
        req,
        400,
        STRING.LOG_REASONS.FILE_VALIDATION_FAILED,
      );
      return res
        .status(400)
        .json({ error: STRING.ERRORS.UPLOAD_FILE_REQUIRED });
    }

    try {
      let invitedDealers = req.body.invitedDealers;
      if (typeof invitedDealers === "string") {
        try {
          invitedDealers = JSON.parse(invitedDealers);
        } catch {
          logRouteRejection(
            req,
            400,
            STRING.LOG_REASONS.VALIDATION_FAILED,
          );
          return res.status(400).json({
            error: STRING.ERRORS.INVITED_DEALERS_JSON_REQUIRED,
          });
        }
      }

      const result = await cds.services.StockLotService.send(
        event,
        {
          file: file.buffer.toString("base64"),
          fileName: file.originalname,
          stockType: req.body.stockType,
          invitedDealers,
          plant: req.body.plant,
          startDateTime: req.body.startDateTime,
          validityEndDateTime: req.body.validityEndDateTime,
        },
      );
      res.json(result);
    } catch (error) {
      next(error);
    }
  };
}

router.post(
  "/previewStockLotUpload",
  cds.middlewares.context(),
  cds.middlewares.auth(),
  multipartUpload(),
  stockLotUploadHandler(STRING.EVENTS.PREVIEW_STOCK_LOT_UPLOAD),
);

router.post(
  "/uploadStockLot",
  cds.middlewares.context(),
  cds.middlewares.auth(),
  multipartUpload(),
  stockLotUploadHandler(STRING.EVENTS.UPLOAD_STOCK_LOT),
);

router.get(
  "/downloadStockLotUploadTemplate",
  cds.middlewares.context(),
  cds.middlewares.auth(),
  async (_req, res, next) => {
    try {
      const buffer = Buffer.from(await createStockLotUploadTemplate());
      stockLotLogger.info(STRING.LOG_MESSAGES.REQUEST_COMPLETED, {
        event: STRING.LOG_EVENTS.REQUEST_COMPLETED,
        operation: _req.path,
        outcome: STRING.LOG_OUTCOMES.SUCCESS,
        userId: _req.user?.id || null,
        template: "stock-lot-upload",
      });

      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="Stock_Lot_Upload_Template.xlsx"',
      );
      res.setHeader("Content-Length", buffer.length);
      res.end(buffer);
    } catch (error) {
      next(error);
    }
  },
);

router.get(
  "/downloadBidExcel",
  cds.middlewares.context(),
  cds.middlewares.auth(),
  async (req, res, next) => {
    try {
      const referenceNo = String(req.query.referenceNo ?? "").trim();
      const buffer = Buffer.from(
        await cds.services.StockLotService.send(
          STRING.EVENTS.EXPORT_STOCK_LOT_BID,
          { referenceNo },
        ),
      );
      const fileReferenceNo = referenceNo.replace(
        /[^A-Za-z0-9_-]/g,
        "_",
      );
      const fileName = `Stock_Lot_Bids_${fileReferenceNo}.xlsx`;

      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${fileName}"`,
      );
      res.setHeader("Content-Length", buffer.length);
      res.status(200).end(buffer);
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  "/importstocklotbid",
  cds.middlewares.context(),
  cds.middlewares.auth(),
  multipartUpload(),
  async (req, res, next) => {
    const file = findUploadedFile(req);
    if (!file) {
      logRouteRejection(
        req,
        400,
        STRING.LOG_REASONS.FILE_VALIDATION_FAILED,
      );
      return res
        .status(400)
        .json({ error: STRING.ERRORS.BID_UPLOAD_FILE_REQUIRED });
    }

    try {
      const result = await cds.services.StockLotService.send(
        STRING.EVENTS.IMPORT_STOCK_LOT_BID,
        {
          referenceNo: req.body.referenceNo,
          file: file.buffer.toString("base64"),
        },
      );
      res.json(result);
    } catch (error) {
      next(error);
    }
  },
);

router.use((error, _req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  const formattedError = formatStockLotError(error);
  const isFailure = formattedError.status >= 500;
  stockLotLogger[isFailure ? "error" : "warn"](
    isFailure
      ? STRING.LOG_MESSAGES.REQUEST_FAILED
      : STRING.LOG_MESSAGES.REQUEST_REJECTED,
    {
      event: isFailure
        ? STRING.LOG_EVENTS.REQUEST_FAILED
        : STRING.LOG_EVENTS.REQUEST_REJECTED,
      operation: _req.path,
      outcome: isFailure
        ? STRING.LOG_OUTCOMES.FAILURE
        : STRING.LOG_OUTCOMES.DENIED,
      reason: error?.code || STRING.LOG_REASONS.PROCESSING_FAILED,
      status: formattedError.status,
      userId: _req.user?.id || null,
    },
  );
  return res.status(formattedError.status).json(formattedError.body);
});

module.exports = router;
