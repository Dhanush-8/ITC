const cds = require("@sap/cds");
const express = require("express");
const multipartUpload = require("../middleware/multipart-upload");

const router = express.Router();

router.post(
  "/uploadExcel",

  cds.middlewares.context(),
  cds.middlewares.auth(),
  multipartUpload(),
  async (req, res, next) => {
    const file = req.files.find(
      (uploadedFile) => uploadedFile.fieldname === "file",
    );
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

      const result = await cds.services.StockLotService.send("uploadExcel", {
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
      const fileName = `Stock_Lot_Bids_${String(req.query.referenceNo).replace(
        /[^A-Za-z0-9_-]/g,
        "_",
      )}.xlsx`;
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
    const file = (req.files || []).find(
      (uploadedFile) => uploadedFile.fieldname === "file",
    );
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

module.exports = router;
