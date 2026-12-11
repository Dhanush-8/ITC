const cds = require("@sap/cds");
const express = require("express");
const multipartUpload = require("../middleware/multipart-upload");
const { formatStockLotError } = require("./stock-lot-errors");

const router = express.Router();

function findUploadedFile(req) {
  const files = Array.isArray(req.files) ? req.files : [];
  return files.find((uploadedFile) => uploadedFile.fieldname === "file");
}

router.post(
  "/uploadStockLot",
  cds.middlewares.context(),
  cds.middlewares.auth(),
  multipartUpload(),
  async (req, res, next) => {
    const file = findUploadedFile(req);
    if (!file) {
      return res.status(400).json({ error: "Please upload an Excel file" });
    }

    try {
      let invitedDealers = req.body.invitedDealers;
      if (typeof invitedDealers === "string") {
        try {
          invitedDealers = JSON.parse(invitedDealers);
        } catch {
          return res
            .status(400)
            .json({ error: "Invited dealers must be a JSON array" });
        }
      }

      const result = await cds.services.StockLotService.send("uploadStockLot", {
        file: file.buffer.toString("base64"),
        fileName: file.originalname,
        stockType: req.body.stockType,
        invitedDealers,
        plant: req.body.plant,
        startDateTime: req.body.startDateTime,
        validityEndDateTime: req.body.validityEndDateTime,
      });
      res.json(result);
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
      const result = await cds.services.StockLotService.send(
        "downloadBidExcel",
        {
          referenceNo: req.query.referenceNo,
          customerId: req.query.customerId,
        },
      );
      const referenceNo = String(req.query.referenceNo).replace(
        /[^A-Za-z0-9_-]/g,
        "_",
      );
      const fileName = `Stock_Lot_Bids_${referenceNo}.xlsx`;
      const buffer = Buffer.from(result.fileContent, "base64");

      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${fileName}"`,
      );
      res.setHeader("Content-Length", buffer.length);
      res.end(buffer);
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  "/uploadBidExcel",
  cds.middlewares.context(),
  cds.middlewares.auth(),
  multipartUpload(),
  async (req, res, next) => {
    const file = findUploadedFile(req);
    if (!file) {
      return res.status(400).json({ error: "Please upload a bid Excel file" });
    }

    try {
      const result = await cds.services.StockLotService.send(
        "uploadBidExcel",
        {
          referenceNo: req.body.referenceNo,
          customerId: req.body.customerId,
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
  return res.status(formattedError.status).json(formattedError.body);
});

module.exports = router;
