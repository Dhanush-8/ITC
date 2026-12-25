using {itc.stockbidding as db} from '../../../db/stock-lot';
using {
    StockLotDashboardResult,
    AuctionStockLotDetails,
    InvitedDealerInputs,
    StockLotUploadPreviewResult,
} from './lib/types';

@requires: [
    'StockLot.Read',
    'StockLot.Manage'
]
service StockLotBranchAdminService {

    @readonly  @requires: 'StockLot.Read'
    entity StockLots              as
        projection on db.StockLots {
            *,
            virtual null as stockType       : String(20),
            virtual null as bidPrice        : Decimal(15, 2),
            virtual null as bidQty          : Decimal(13, 3),
            virtual null as deliveryAddress : String(255)
        };

    @restrict: [
        {
            grant: 'READ',
            to   : 'StockLot.Read'
        },
        {
            grant: 'DELETE',
            to   : 'StockLot.Manage'
        }
    ]
    entity StockLotAuctions       as projection on db.StockLotAuctions;

    @readonly  @requires: 'StockLot.Read'
    entity StockLotBids           as projection on db.StockLotBids;

    @readonly  @requires: 'StockLot.Read'
    entity StockLotInvitedDealers as projection on db.StockLotInvitedDealers;

    @readonly
    entity StockLotTypes          as
        projection on db.StockLotTypes {
            code,
            name,
            stockClass
        };

    @requires: 'StockLot.Read'
    function getstocklotdashboard()                                returns StockLotDashboardResult;

    @requires: 'StockLot.Read'
    function getAuctionStockLotDetails(referenceNo: String(30))    returns AuctionStockLotDetails;

    @requires: 'StockLot.Manage'
    function downloadStockLotUploadTemplate()                      returns LargeBinary;

    @requires: 'StockLot.Manage'
    action   previewStockLotUpload(file: LargeString,
                                   fileName: String(255),
                                   stockType: String(20),
                                   invitedDealers: InvitedDealerInputs,
                                   plant: String(10),
                                   startDateTime: Timestamp,
                                   validityEndDateTime: Timestamp) returns StockLotUploadPreviewResult;


}
