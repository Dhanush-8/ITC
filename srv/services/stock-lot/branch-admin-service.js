const cds = require("@sap/cds");
const c = require("./lib/common");
const review = require("./lib/review");
const uploads = require("./lib/upload");
const { approveBid } = require("./lib/approval");
const { createStockLotUploadTemplate } = require("./lib/workbooks");
const { AUCTION_STATUS, LOT_STATUS, text } = c;

async function updateAuctionStatuses() {
  const { StockLotAuctions } = c.db();
  const now = new Date().toISOString();
  await UPDATE(StockLotAuctions)
    .set({ status: AUCTION_STATUS.CLOSED })
    .where({
      status: { in: [AUCTION_STATUS.UPLOADED, AUCTION_STATUS.OPEN] },
      validityEndDateTime: { "<=": now },
    });
  await UPDATE(StockLotAuctions)
    .set({ status: AUCTION_STATUS.OPEN })
    .where({
      status: AUCTION_STATUS.UPLOADED,
      startDateTime: { "<=": now },
      validityEndDateTime: { ">": now },
    });
}

const bidColumns = {
  ref: ["bids"],
  expand: ["*", { ref: ["invitedDealer"], expand: ["*"] }],
};

module.exports = class StockLotBranchAdminService extends (
  cds.ApplicationService
) {
  init() {
    const { StockLots, StockLotAuctions } = this.entities;
    this.before("*", c.setErp);

    this.before("READ", StockLots, (req) => {
      const columns = req.query.SELECT.columns || ["*"];
      if (!columns.some((col) => col.func === "count")) {
        req.query.SELECT.columns = [
          ...columns.filter((col) => col.ref?.[0] !== "bids"),
          bidColumns,
        ];
      }
      req.query.where({ status: { "!=": LOT_STATUS.APPROVED } });
    });

    this.on("getstocklotdashboard", review.dashboard);
    this.on("getAuctionStockLotDetails", review.auctionDetails);
    this.on("downloadStockLotUploadTemplate", async (req) =>
      c.sendXlsx(
        req,
        await createStockLotUploadTemplate(),
        "Stock_Lot_Upload_Template.xlsx",
      ),
    );

    this.on("previewStockLotUpload", uploads.preview);

    cds.once("served", () => {
      cds.spawn(updateAuctionStatuses);
      cds.spawn({ every: 60_000 }, updateAuctionStatuses);
    });

    return super.init();
  }
};
