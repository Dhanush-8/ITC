using {itc.stockbidding as db} from '../../../db/stock-lot';
using {BidInputs, BidSubmissionResult, AuctionStockLotDetail, AuctionReference} from './lib/types';

@requires: 'StockLot.Bid'
service DealerStockLotService {

    entity StockLots as projection on db.StockLots {
        *,
        auction.referenceNo    as referenceNo,
        auction.stockType.code as stockType,
        machine.code           as machine,
        packing.code           as packing,
        virtual null as bidPrice        : Decimal(15,2),
        virtual null as bidQty          : Decimal(13,3),
        virtual null as deliveryAddress : String(255)
    } excluding { floorPrice, auction, bids};

    function getOpenAuctionReferencesForDealer() returns array of AuctionReference;
    function getStockLotForDealer(referenceNo: String(30)) returns many AuctionStockLotDetail;
    function exportstocklotbid(referenceNo: String(30)) returns LargeBinary;
    action submitBid(referenceNo: String(30), bids: BidInputs) returns BidSubmissionResult;
    action importstocklotbid(referenceNo: String(30), file: LargeString) returns BidSubmissionResult;

}