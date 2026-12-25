const cds = require("@sap/cds");
const c = require("./lib/common");
const review = require("./lib/review");
const uploads = require("./lib/upload");
const { approveBid } = require("./lib/approval");
const { createStockLotUploadTemplate } = require("./lib/workbooks");
const { AUCTION_STATUS, LOT_STATUS, text } = c;

module.exports = class NsmStockLotService extends cds.ApplicationService {
  init() {
    const { StockLots, StockLotAuctions } = this.entities;
    this.before("*", c.setErp);
    return super.init();
  }
};
