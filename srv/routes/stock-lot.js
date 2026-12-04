const cds = require("@sap/cds");
const express = require("express");
const multipartUpload = require("../middleware/multipart-upload");

const router = express.Router();

router.post(
  "/uploadExcel",
  cds.auth(),
  multipartUpload(),
  async (req, res, next) => {
    const file = req.files.find((uploadedFile) => uploadedFile.fieldname === "file");
    if (!file) {
      return res.status(400).json({ error: "Please upload an Excel file" });
    }

    try {
      const result = await cds.services.StockLotService.send("uploadExcel", {
        file: file.buffer.toString("base64"),
        fileName: file.originalname,
        stockType: req.body.stockType,
        customerName: req.body.customerName,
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

module.exports = router;
