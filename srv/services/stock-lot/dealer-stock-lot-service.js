const cds = require("@sap/cds");
const c = require("./lib/common");
const { submitBids } = require("./lib/bidding");
const { validateAndReadExcel } = require("./lib/file-validator");
const { parseBidWorkbook } = require("./lib/auction-inputs");
const { createBidWorkbook } = require("./lib/workbooks");
const { STRING, reject, text } = c;

module.exports = class StockLotDealerService extends cds.ApplicationService {
  init() {
    const { StockLots } = this.entities;
    const requireReference = (req) =>
      text(req.data.referenceNo) ||
      reject(req, 400, STRING.ERRORS.REFERENCE_NUMBER_REQUIRED);

    const submittedLotIds = async (customerId) => {
      const bids = await SELECT.from(c.db().StockLotBids)
        .columns("stockLot_ID")
        .where({ "invitedDealer.customerId": customerId });
      return new Set(bids.map((b) => b.stockLot_ID));
    };

    // The dealer identity always comes from the token, never from req.data
    this.before("*", async (req) => {
      c.setErp(req);
      req.customerId = await c.resolveDealerCustomerId(req);
    });

    this.before("READ", StockLots, async (req) => {
      const invites = await SELECT.from(c.db().StockLotInvitedDealers)
        .columns("auction_referenceNo")
        .where({ customerId: req.customerId });
      const refs = invites.map((i) => i.auction_referenceNo);
      req.query.where({ referenceNo: { in: refs.length ? refs : [""] } });

      const submitted = await submittedLotIds(req.customerId);
      if (submitted.size) req.query.where({ ID: { "not in": [...submitted] } });
    });

    this.on("getStockLotForDealer", async (req) => {
      const lots = await c.getDealerLots(
        req,
        requireReference(req),
        req.customerId,
      );
      const submitted = await submittedLotIds(req.customerId);
      return lots.filter((lot) => !submitted.has(lot.ID));
    });

    this.on("submitBid", (req) =>
      submitBids(req, requireReference(req), req.customerId, req.data.bids),
    );

    this.on("importstocklotbid", (req) => {
      const referenceNo = requireReference(req);
      let bids;
      try {
        bids = parseBidWorkbook(validateAndReadExcel(req.data.file));
      } catch (error) {
        return reject(
          req,
          400,
          error.message,
          STRING.LOG_REASONS.FILE_VALIDATION_FAILED,
        );
      }
      // the auction stays open for the other dealers
      return submitBids(req, referenceNo, req.customerId, bids);
    });

    this.on("exportstocklotbid", async (req) => {
      const { StockLotInvitedDealers, StockLots: Lots } = c.db();
      const referenceNo = requireReference(req);
      const invitation = await SELECT.one.from(StockLotInvitedDealers).where({
        auction_referenceNo: referenceNo,
        customerId: req.customerId,
      });
      if (!invitation) {
        return reject(
          req,
          404,
          STRING.ERRORS.AUCTION_OR_INVITATION_NOT_FOUND,
          STRING.LOG_REASONS.NOT_INVITED,
        );
      }
      const lots = await SELECT.from(Lots).where({
        auction_referenceNo: referenceNo,
      });
      const submitted = await submittedLotIds(req.customerId);
      const open = lots.filter((lot) => !submitted.has(lot.ID));
      const buffer = await createBidWorkbook(open.map(c.withoutFloorPrice), []);
      return c.sendXlsx(
        req,
        buffer,
        `Stock_Lot_Bids_${c.safeName(referenceNo)}.xlsx`,
      );
    });

    return super.init();
  }
};
