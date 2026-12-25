const c = require("./common");
const { createStockLotsWorkbook } = require("./workbooks");
const { STRING, AUCTION_STATUS, LOT_STATUS, reject, text, formatLot } = c;

async function findAuction(req) {
  const referenceNo = text(req.data.referenceNo);
  if (!referenceNo)
    return reject(req, 400, STRING.ERRORS.REFERENCE_NUMBER_REQUIRED);
  const auction = await SELECT.one
    .from(c.db().StockLotAuctions)
    .where({ referenceNo });
  return auction || reject(req, 404, STRING.ERRORS.AUCTION_NOT_FOUND);
}

async function dashboard() {
  const { StockLotBids, StockLotInvitedDealers, StockLotAuctions } = c.db();
  const invited = await SELECT.from(StockLotInvitedDealers)
    .columns("auction_referenceNo", "count(*) as count")
    .groupBy("auction_referenceNo");
  const invitedBy = new Map(
    invited.map((r) => [r.auction_referenceNo, Number(r.count)]),
  );
  const auctions =
    await SELECT.from(StockLotAuctions).orderBy("uploadedAt desc");
  const byStatus = new Map();

  for (const a of auctions)
    byStatus.set(a.status, (byStatus.get(a.status) || 0) + 1);
  const total = await SELECT.one
    .from(StockLotBids)
    .columns("count(*) as count");

  return {
    totalBiddings: Number(total?.count || 0),
    openForBidding: byStatus.get(AUCTION_STATUS.OPEN) || 0,
    uploadedAuctions: byStatus.get(AUCTION_STATUS.UPLOADED) || 0,
    closedAuctions: byStatus.get(AUCTION_STATUS.CLOSED) || 0,
    statusCounts: [...byStatus].map(([status, n]) => ({ status, count: n })),
    auctions: auctions.map((a) => ({
      referenceNo: a.referenceNo,
      uploadedAt: a.uploadedAt,
      startDateTime: a.startDateTime,
      validityEndDateTime: a.validityEndDateTime,
      stockType: a.stockType_code ?? null,
      invitedDealersCount: invitedBy.get(a.referenceNo) || 0,
      bidsReceived: a.bidsReceived || 0,
      status: a.status,
    })),
  };
}

async function auctionDetails(req) {
  const { StockLots, StockLotBids, StockLotInvitedDealers } = c.db();
  const auction = await findAuction(req);
  const where = { auction_referenceNo: auction.referenceNo };
  const lots = await SELECT.from(StockLots).where(where);
  return {
    referenceNo: auction.referenceNo,
    status: auction.status,
    stockType: auction.stockType_code ?? null,
    totalInvitedDealers: await count(StockLotInvitedDealers, where),
    totalBidsReceived: lots.length
      ? await count(StockLotBids, {
          stockLot_ID: { in: lots.map((l) => l.ID) },
        })
      : 0,
    stockLots: lots.map(formatLot),
  };
}

module.exports = {
  dashboard,
  auctionDetails
}
