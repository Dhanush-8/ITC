const express = require("express");
const stockLotRoutes = require("./stock-lot");

const router = express.Router();

router.use("/stock-lot", stockLotRoutes);

module.exports = router;
