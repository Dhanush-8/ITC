const cds = require("@sap/cds");
const express = require("express");
const multipartUpload = require("../middleware/multipart-upload");
const { formatStockLotError } = require("./stock-lot-errors");
const STRING = require("../utils/constants/stocklot-strings");
const { getLogger } = require("../lib/logging/logger");

const router = express.Router();
const v1 = express.Router();
router.use("/v1", v1);
const logger = getLogger(STRING.LOG_MODULES.STOCK_LOT);

const secured = (scope) => [
  cds.middlewares.context(),
  cds.middlewares.auth(),
  (_req, res, next) =>
    cds.context.user?.is(scope)
      ? next()
      : res.status(403).json({ error: "Forbidden" }),
  multipartUpload(),
];

const uploadTo =
  (serviceName, event, payload, missing) => async (req, res, next) => {
    const file = (Array.isArray(req.files) ? req.files : []).find(
      (f) => f.fieldname === "file",
    );
    if (!file) return res.status(400).json({ error: missing });
    let data;
    try {
      data = payload(req.body, file);
    } catch {
      return res
        .status(400)
        .json({ error: STRING.ERRORS.INVITED_DEALERS_JSON_REQUIRED });
    }

    try {
      const service = await cds.connect.to(serviceName);
      res.json(
        await service.send(event, {
          ...data,
          file: file.buffer.toString("base64"),
        }),
      );
    } catch (error) {
      next(error);
    }
  };
const lotPayload = (body, file) => ({
  fileName: file.originalname,
  stockType: body.stockType,
  invitedDealers:
    typeof body.invitedDealers === "string"
      ? JSON.parse(body.invitedDealers)
      : body.invitedDealers,
  plant: body.plant,
  startDateTime: body.startDateTime,
  validityEndDateTime: body.validityEndDateTime,
});

for (const event of ["previewStockLotUpload", "uploadStockLot"]) {
  v1.post(
    `/${event}`,
    secured("StockLot.Manage"),
    uploadTo(
      "StockLotBranchAdminService",
      event,
      lotPayload,
      STRING.ERRORS.UPLOAD_FILE_REQUIRED,
    ),
  );
}

v1.post(
  "/importstocklotbid",
  secured("StockLot.Bid"),
  uploadTo(
    "DealerStockLotService",
    "importStockLotBid",
    (body, file) => ({ referenceNo: body.referenceNo }),
    STRING.ERRORS.BID_UPLOAD_FILE_REQUIRED,
  ),
);

router.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const { status, body } = formatStockLotError(error);
  logger[status >= 500 ? "error" : "warn"](STRING.LOG_MESSAGES.REQUEST_FAILED, {
    operation: req.path,
    status,
    reason: error?.code || STRING.LOG_REASONS.PROCESSING_FAILED,
    userId: req.user?.id || null,
  });
  return res.status(status).json(body);
});

module.exports = router;
