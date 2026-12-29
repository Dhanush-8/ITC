using {itc.stockbidding as db} from '../../../db/stock-lot';
using {
    itc.stockbidding.types.AuctionReferenceList          as AuctionReferenceList,
    itc.stockbidding.types.AuctionStockLotDetail         as AuctionStockLotDetail,
    itc.stockbidding.types.AuctionStockLotDetails        as AuctionStockLotDetails,
    itc.stockbidding.types.BidApprovalResult             as BidApprovalResult,
    itc.stockbidding.types.BidInputs                     as BidInputs,
    itc.stockbidding.types.BidSubmissionResult           as BidSubmissionResult,
    itc.stockbidding.types.InvitedDealerInputs           as InvitedDealerInputs,
    itc.stockbidding.types.ReviewerAuctionLotDetailsList as ReviewerAuctionLotDetailsList,
    itc.stockbidding.types.StockLotDashboardResult       as StockLotDashboardResult,
    itc.stockbidding.types.StockLotUploadPreviewResult   as StockLotUploadPreviewResult,
    itc.stockbidding.types.UploadResult                  as UploadResult
} from './stock-lot-service-types';

service StockLotService {

    @requires: 'StockLot.Approve'
    function getReviewerAuctionBids(referenceNo: String(30),
                                    @Core.OptionalParameter: true
                                    customerId: String(40))        returns ReviewerAuctionLotDetailsList;

    @requires: [
        'StockLot.Read',
        'StockLot.Approve'
    ]
    entity StockLots              as
        projection on db.StockLots {
            *,
            virtual null as stockType       : String(20),
            virtual null as bidPrice        : Decimal(15, 2),
            virtual null as bidQty          : Decimal(13, 3),
            virtual null as deliveryAddress : String(255),
            virtual null as consignee       : String(255)
        };

    @requires: [
        'StockLot.Read',
        'StockLot.Approve'
    ]
    entity StockLotBids           as projection on db.StockLotBids;

    @readOnly
    entity StockLotTypes          as
        projection on db.StockLotTypes {
            code,
            name,
            stockClass
        };

    @requires: [
        'StockLot.Approve',
        'StockLot.Manage'
    ]
    entity StockLotAuctions       as projection on db.StockLotAuctions;

    entity StockLotInvitedDealers as projection on db.StockLotInvitedDealers;

    function getSlotAuction(referenceNo: String(30),
                            customerId: String(40))                returns many AuctionStockLotDetail;

    function getStockLotForDealer(referenceNo: String(30))         returns many AuctionStockLotDetail;

    @requires: 'StockLot.Approve'
    function getOpenAuctionReferences(customerId: String(40))      returns AuctionReferenceList;

    @requires: 'StockLot.Bid'
    function getOpenAuctionReferencesForDealer()                   returns AuctionReferenceList;

    @requires: [
        'StockLot.Approve',
        'StockLot.Manage'
    ]
    function getstocklotdashboard()                                returns StockLotDashboardResult;

    function getAuctionStockLotDetails(referenceNo: String(30))    returns AuctionStockLotDetails;

    @requires: 'StockLot.Bid'
    action   submitBid(referenceNo: String(30),
                       bids: BidInputs)                            returns BidSubmissionResult;

    @requires: 'StockLot.Approve'
    action   approveBid(referenceNo: String(30),
                        customerId: String(40),
                        stockLotID: UUID)                          returns BidApprovalResult;

    @requires: 'StockLot.Bid'
    function exportstocklotbid(referenceNo: String(30))            returns LargeBinary;

    function downloadStockLots(referenceNo: String(30),
                               @Core.OptionalParameter: true
                               plant: String(10),
                               @Core.OptionalParameter: true
                               packing: String(50),
                               @Core.OptionalParameter: true
                               paperMachine: String(50),
                               @Core.OptionalParameter: true
                               customerId: String(40),
                               @Core.OptionalParameter: true
                               status: db.AuctionStatus)           returns LargeBinary;

    @requires: 'StockLot.Manage'
    function downloadStockLotUploadTemplate()                      returns LargeBinary;

    @requires: 'StockLot.Bid'
    action   importstocklotbid(referenceNo: String(30),
                               file: LargeString)                  returns BidSubmissionResult;

    @requires: 'StockLot.Manage'
    action   uploadStockLot(file: LargeString,
                            fileName: String(255),
                            stockType: String(20),
                            invitedDealers: InvitedDealerInputs,
                            plant: String(10),
                            startDateTime: Timestamp,
                            validityEndDateTime: Timestamp)        returns UploadResult;

    @requires: 'StockLot.Manage'
    action   previewStockLotUpload(file: LargeString,
                                   fileName: String(255),
                                   stockType: String(20),
                                   invitedDealers: InvitedDealerInputs,
                                   plant: String(10),
                                   startDateTime: Timestamp,
                                   validityEndDateTime: Timestamp) returns StockLotUploadPreviewResult;
}
