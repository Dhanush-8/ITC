using {itc.stockbidding as db} from '../../../db/stock-lot';
using {
    ReviewerAuctionBidsResult,
    BidApprovalResult,
    StockLotDashboardResult
} from './lib/types';

@requires: 'StockLot.Approve'
service NsmStockLotService {

    @readonly
    entity StockLots        as projection on db.StockLots;

    @readonly
    entity StockLotAuctions as projection on db.StockLotAuctions;

    function getReviewerAuctionBids(referenceNo: String(30), customerId: String(40))       returns ReviewerAuctionBidsResult;

    action   approveBid(referenceNo: String(30), customerId: String(40), stockLotID: UUID) returns BidApprovalResult;

    @requires: 'StockLot.Read'
    function getstocklotdashboard()                                                        returns StockLotDashboardResult;

}
