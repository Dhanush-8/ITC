const { getErp } = require("../../../utils/commons/erp-context");
const STRING = require("../../../utils/constants/stocklot-strings");
const { getLogger } = require("../../../lib/logging/logger");
const {
  getEmailSearchUsername,
} = require("../../../utils/commons/email-search");

const { getErp } = require("../../../utils/commons/erp-context");
const { connectToErp } = require("../integrations/erp-connection");
const logger = getLogger(STRING.LOG_MODULES.STOCK_LOT);

const AUCTION_STATUS = Object.freeze({
  UPLOADED: "UPLOADED",
  OPEN: "OPEN",
  CLOSED: "CLOSED",
});
const LOT_STATUS = Object.freeze({
  OPEN: "OPEN",
  IN_PROGRESS: "IN_PROGRESS",
  APPROVED: "APPROVED",
  SUBMITTED: "SUBMITTED",
});
const db = () => cds.entities("itc.stockbidding");
const text = (value) => String(value ?? "").trim();
const format = (template, values = {}) =>
  String(template).replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ""));

function reject(
  req,
  status,
  message,
  reason = STRING.LOG_REASONS.VALIDATION_FAILED,
) {
  const failure = status >= 500;
  logger[failure ? "error" : "warn"](
    failure
      ? STRING.LOG_MESSAGES.REQUEST_FAILED
      : STRING.LOG_MESSAGES.REQUEST_REJECTED,
    {
      event: failure
        ? STRING.LOG_EVENTS.REQUEST_FAILED
        : STRING.LOG_EVENTS.REQUEST_REJECTED,
      operation: req.event || null,
      outcome: failure
        ? STRING.LOG_OUTCOMES.FAILURE
        : STRING.LOG_OUTCOMES.DENIED,
      reason,
      status,
      userId: req.user?.id || null,
      referenceNo: req.data?.referenceNo || null,
    },
  );
  return req.reject(status, message);
}

function setErp(req) {
  req.erp = text(getErp(req)).toUpperCase();
}

function formatLot({ machine_code, packing_code, ...lot }) {
  return {
    ...lot,
    machine: machine_code ?? lot.machine ?? null,
    packing: packing_code ?? lot.packing ?? null,
  };
}

function withoutFloorPrice({ floorPrice, ...lot }) {
  return lot;
}

function sendXlsx(req, buffer, fileName) {
  const res = req.http.res;
  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
  return res.status(200).send(Buffer.from(buffer));
}

const safeName = (value) => value.replace(/[^A-Za-z0-9_-]/g, "_");

async function resolveDealerCustomerId(req) {
  const email = text(getJwtClaims(req.user).email);
  if (!email) return reject(req, 401, STRING.ERRORS.TOKEN_EMAIL_REQUIRED);
  const username = getEmailSearchUsername(email);
  if (!username) return reject(req, 400, STRING.ERRORS.TOKEN_EMAIL_INVALID);

  const erp = await connectToErp(req);
  const rows = await erp.run(
    SELECT.from(erp.entities.User_DetailsSet).where({ Email_serach: username }),
  );
  const ids = [
    ...new Set(
      rows.map((r) => text(r.User).replace(/^C1300/i, "")).filter(Boolean),
    ),
  ];
  if (!ids.length)
    return reject(req, 404, STRING.ERRORS.DEALER_CUSTOMER_NOT_FOUND);
  if (ids.length > 1)
    return reject(req, 409, STRING.ERRORS.DEALER_CUSTOMER_AMBIGUOUS);
  return ids[0];
}

async function getOpenAuctionReferences(customerId) {
  const { StockLotInvitedDealers, StockLotAuctions } = db();
  const query = SELECT.from(StockLotInvitedDealers).columns(
    "auction_referenceNo",
  );
  if (customerId) query.where({ customerId });
  const refs = [...new Set((await query).map((i) => i.auction_referenceNo))];
  if (!refs.length) return [];
  return SELECT.from(StockLotAuctions)
    .columns("referenceNo")
    .where({
      referenceNo: { in: refs },
      status: { in: [AUCTION_STATUS.OPEN, AUCTION_STATUS.UPLOADED] },
      validityEndDateTime: { ">": new Date().toISOString() },
    });
}

/** Lots of one open auction with the given dealer's own bids. Never returns floorPrice. */
async function getDealerLots(req, referenceNo, customerId) {
  const { StockLotInvitedDealers, StockLotAuctions, StockLots, StockLotBids } =
    db();
  if (!referenceNo || !customerId) {
    return reject(req, 400, STRING.ERRORS.REFERENCE_AND_CUSTOMER_REQUIRED);
  }
  const invitation = await SELECT.one
    .from(StockLotInvitedDealers)
    .where({ auction_referenceNo: referenceNo, customerId });
  if (!invitation) {
    return reject(
      req,
      404,
      STRING.ERRORS.AUCTION_OR_INVITATION_NOT_FOUND,
      STRING.LOG_REASONS.NOT_INVITED,
    );
  }
  const auction = await SELECT.one
    .from(StockLotAuctions)
    .where({ referenceNo });
  if (auction?.status !== AUCTION_STATUS.OPEN)
    return reject(req, 404, STRING.ERRORS.AUCTION_NOT_FOUND);

  const lots = await SELECT.from(StockLots).where({
    auction_referenceNo: referenceNo,
  });
  const bids = lots.length
    ? await SELECT.from(StockLotBids).where({
        invitedDealer_ID: invitation.ID,
        stockLot_ID: { in: lots.map((l) => l.ID) },
      })
    : [];
  const bidByLot = new Map(bids.map((b) => [b.stockLot_ID, b]));
  return lots.map((lot) => {
    const bid = bidByLot.get(lot.ID);
    return {
      ...withoutFloorPrice(formatLot(lot)),
      stockType: auction.stockType_code ?? null,
      bidPrice: bid?.bidPrice ?? null,
      bidQty: bid?.bidQty ?? null,
      deliveryAddress: bid?.deliveryAddress ?? null,
    };
  });
}

module.exports = {
  STRING,
  logger,
  AUCTION_STATUS,
  LOT_STATUS,
  db,
  text,
  format,
  reject,
  setErp,
  formatLot,
  withoutFloorPrice,
  sendXlsx,
  safeName,
  resolveDealerCustomerId,
  getOpenAuctionReferences,
  getDealerLots,
};