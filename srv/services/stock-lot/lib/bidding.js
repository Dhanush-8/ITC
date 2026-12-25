const c = require("./common");
const { STRING, AUCTION_STATUS, LOT_STATUS, reject, format, text } = c;

function normalizeBids(req, bids) {
  if (!Array.isArray(bids) || !bids.length) return reject(req, 400, STRING.ERRORS.AT_LEAST_ONE_BID_REQUIRED);
  const seen = new Set();
  return bids.map((bid, i) => {
    const index = i + 1;
    const stockLotID = text(bid?.stockLotID);
    const bidPrice = Number(bid?.bidPrice);
    const bidQty = Number(bid?.bidQty);
    const deliveryAddress = text(bid?.deliveryAddress);
    if (!stockLotID) reject(req, 400, format(STRING.ERRORS.BID_STOCK_LOT_ID_REQUIRED, { index }));
    if (seen.has(stockLotID)) reject(req, 400, format(STRING.ERRORS.DUPLICATE_BID_STOCK_LOT, { stockLotID }));
    if (!(Number.isFinite(bidPrice) && bidPrice > 0)) reject(req, 400, format(STRING.ERRORS.BID_PRICE_MUST_BE_POSITIVE, { index }));
    if (!(Number.isFinite(bidQty) && bidQty > 0)) reject(req, 400, format(STRING.ERRORS.BID_QUANTITY_MUST_BE_POSITIVE, { index }));
    if (!deliveryAddress) reject(req, 400, format(STRING.ERRORS.BID_DELIVERY_ADDRESS_REQUIRED, { index }));
    seen.add(stockLotID);
    return { stockLotID, bidPrice, bidQty, deliveryAddress };
  });
}

function checkLot(req, lot, bid) {
  const values = { stockLotID: bid.stockLotID };
  const fail = (status, key) => reject(req, status, format(STRING.ERRORS[key], values));
  if (!lot) return fail(404, "BID_STOCK_LOT_NOT_FOUND");
  if (lot.status === LOT_STATUS.APPROVED) return reject(req, 409, "Stock lot is already approved");
  if (lot.floorPrice == null || lot.floorPrice === "") return fail(400, "STOCK_LOT_FLOOR_PRICE_MISSING");
  if (!Number.isFinite(Number(lot.floorPrice))) return fail(400, "STOCK_LOT_FLOOR_PRICE_INVALID");
  if (bid.bidPrice <= Number(lot.floorPrice)) return fail(400, "BID_PRICE_MUST_EXCEED_FLOOR");
  if (lot.aval_qty == null) return fail(400, "STOCK_LOT_QUANTITY_MISSING");
  if (!Number.isFinite(Number(lot.aval_qty))) return fail(400, "STOCK_LOT_QUANTITY_INVALID");
  if (bid.bidQty > Number(lot.aval_qty)) return fail(400, "BID_QUANTITY_EXCEEDS_AVAILABLE");
}

/** Runs in the request transaction: any reject rolls back every bid. */
async function submitBids(req, referenceNo, customerId, input) {
  const { StockLotAuctions, StockLotInvitedDealers, StockLots, StockLotBids } = c.db();
  const bids = normalizeBids(req, input);

  const auction = await SELECT.one.from(StockLotAuctions).where({ referenceNo });
  const invitation = await SELECT.one
    .from(StockLotInvitedDealers)
    .where({ auction_referenceNo: referenceNo, customerId })
    .forUpdate();
  if (!auction || !invitation) {
    return reject(req, 404, STRING.ERRORS.AUCTION_OR_INVITATION_NOT_FOUND, STRING.LOG_REASONS.NOT_INVITED);
  }
  const now = Date.now();
  if (
    auction.status === AUCTION_STATUS.CLOSED ||
    (auction.validityEndDateTime && Date.parse(auction.validityEndDateTime) <= now)
  ) {
    return reject(req, 409, STRING.ERRORS.BIDDING_PERIOD_CLOSED, STRING.LOG_REASONS.BID_PERIOD_CLOSED);
  }
  if (auction.startDateTime && Date.parse(auction.startDateTime) > now) {
    return reject(req, 409, "Bidding has not started yet");
  }

  const alreadyBid = await SELECT.one.from(StockLotBids).where({ invitedDealer_ID: invitation.ID });
  const results = [];
  for (const bid of bids) {
    const lot = await SELECT.one
      .from(StockLots)
      .where({ ID: bid.stockLotID, auction_referenceNo: referenceNo })
      .forUpdate();
    checkLot(req, lot, bid);

    const key = { invitedDealer_ID: invitation.ID, stockLot_ID: bid.stockLotID };
    if (await SELECT.one.from(StockLotBids).where(key)) {
      return reject(req, 409, format(STRING.ERRORS.BID_ALREADY_SUBMITTED, { stockLotID: bid.stockLotID }));
    }
    const { stockLotID, ...values } = bid;
    await INSERT.into(StockLotBids).entries({ ...key, ...values, status: "SUBMITTED" });
    await UPDATE(StockLots).set({ status: LOT_STATUS.IN_PROGRESS }).where({ ID: stockLotID });
    results.push({ ...bid, status: "SUBMITTED" });
  }

  if (!alreadyBid) {
    await UPDATE(StockLotAuctions).set({ bidsReceived: { "+=": 1 } }).where({ referenceNo });
  }
  const { bidsReceived } = await SELECT.one.from(StockLotAuctions).columns("bidsReceived").where({ referenceNo });

  req.on("succeeded", () =>
    c.logger.info(STRING.LOG_MESSAGES.BID_SUBMISSION_COMPLETED, {
      event: STRING.LOG_EVENTS.BID_SUBMISSION_COMPLETED,
      outcome: STRING.LOG_OUTCOMES.SUCCESS,
      userId: req.user?.id || null,
      referenceNo,
      bidCount: bids.length,
    }),
  );
  return { referenceNo, bidsReceived, results };
}

module.exports = { submitBids };
