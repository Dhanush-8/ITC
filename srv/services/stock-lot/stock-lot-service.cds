using {itc.stockbidding as db} from '../../../db/stock-lot';


service StockLotService {

    type InvitedDealerInput {
        customerId    : String(40);
        customerName  : String(120);
        customerEmail : String(255);
    }

    type InvitedDealerInputs : array of InvitedDealerInput;

    type UploadValidationError {
        excelRow   : Integer;
        fieldName  : String(80);
        errorCode  : String(40);
        message    : String(500);
        sourceValue : String(255);
    }

    type UploadValidationErrors : array of UploadValidationError;

    type UploadResult {
        uploadBatchID : UUID;
        status        : String(30);
        totalRows     : Integer;
        acceptedRows  : Integer;
        rejectedRows  : Integer;
        message       : LargeString;
        errors        : UploadValidationErrors;
        lotNumbers    : array of String;
        referenceNo   : String(30);
    }

    type StockLotUploadPreviewRow {
        excelRow       : Integer;
        lotNumber      : String(50);
        status         : db.StockLotStatus;
        machine        : String(50);
        machineCode    : String(50);
        sloc           : String(20);
        category       : String(20);
        orderId        : String(20);
        item           : String(10);
        materialNo     : String(20);
        type_code      : String(20);
        packing        : String(50);
        packingCode    : String(50);
        gsm            : Decimal(13, 3);
        width          : Decimal(13, 3);
        length         : Decimal(13, 3);
        roll_od        : Decimal(13, 3);
        coreType       : String(50);
        rollsPerPack   : Decimal(13, 3);
        net_wt         : Decimal(13, 3);
        age            : String(40);
        prod_code      : String(50);
        sales_office   : String(50);
        stockClass     : String(1);
        aval_qty       : Decimal(13, 3);
        grood_wt       : Decimal(13, 3);
        sto_no         : String(50);
        plant          : String(10);
        description    : String(255);
        floorPrice     : Decimal(15, 2);
    }

    type StockLotUploadPreviewRows : array of StockLotUploadPreviewRow;

    type StockLotUploadPreviewResult {
        status              : String(30);
        totalRows           : Integer;
        acceptedRows        : Integer;
        rejectedRows        : Integer;
        message             : LargeString;
        errors              : UploadValidationErrors;
        fileName            : String(255);
        stockType           : String(20);
        plant               : String(10);
        startDateTime       : Timestamp;
        validityEndDateTime : Timestamp;
        invitedDealers      : InvitedDealerInputs;
        stockLots           : StockLotUploadPreviewRows;
    }

    type BidInput {
        stockLotID      : UUID;
        bidPrice        : Decimal(15, 2);
        bidQty          : Decimal(13, 3);
        deliveryAddress : String(255);
        consignee       : String(255);
    }

    type BidInputs : array of BidInput;

    type BidSubmissionItemResult {
        stockLotID      : UUID;
        bidPrice        : Decimal(15, 2);
        bidQty          : Decimal(13, 3);
        deliveryAddress : String(255);
        consignee       : String(255);
        status          : String(20);
    }

    type BidSubmissionResult {
        referenceNo : String(30);
        bidsReceived : Integer;
        results : array of BidSubmissionItemResult;
    }

    type BidApprovalResult {
        referenceNo : String(30);
        customerId  : String(40);
        stockLotID  : UUID;
        status      : String(20);
        emailSent   : Boolean;
    }

    type ReviewerAuctionLotDetails {
        ID                  : UUID;
        lotNumber           : String(50);
        status              : db.StockLotStatus;
        uploadBatch_ID      : UUID;
        auction_referenceNo : String(30);
        machine             : String(50);
        sloc                : String(20);
        category            : String(20);
        orderId             : String(20);
        item                : String(10);
        materialNo          : String(20);
        type_code           : String(20);
        packing             : String(50);
        gsm                 : Decimal(13, 3);
        width               : Decimal(13, 3);
        length              : Decimal(13, 3);
        roll_od             : Decimal(13, 3);
        coreType            : String(50);
        rollsPerPack        : Decimal(13, 3);
        net_wt              : Decimal(13, 3);
        age                 : String(40);
        prod_code           : String(50);
        sales_office        : String(50);
        stockClass          : String(1);
        aval_qty            : Decimal(13, 3);
        grood_wt            : Decimal(13, 3);
        sto_no              : String(50);
        plant               : String(10);
        description         : String(255);
        createdAt           : Timestamp;
        createdBy           : String(255);
        modifiedAt          : Timestamp;
        modifiedBy          : String(255);
        bidPrice            : Decimal(15, 2);
        bidQty              : Decimal(13, 3);
        deliveryAddress     : String(255);
        consignee           : String(255);
        bidStatus           : String(20);
        bidCreatedAt        : Timestamp;
        bidModifiedAt       : Timestamp;
    }

    type ReviewerCustomerAuctionBids {
        customerId   : String(40);
        customerName : String(120);
        lots         : array of ReviewerAuctionLotDetails;
    }

    type ReviewerCustomerAuctionBidsList : array of ReviewerCustomerAuctionBids;

    type ReviewerAuctionLotDetailsList : {
       bids :  ReviewerCustomerAuctionBidsList;
        totalInvitedDealers : Integer;
        totalBidsReceived   : Integer;
        status              : db.AuctionStatus;
        stockType           : String(20);
        validityEndDateTime : Timestamp;
    }

      function getReviewerAuctionBids(referenceNo: String(30),
                                    @Core.OptionalParameter: true
                                    customerId: String(40))
        returns ReviewerAuctionLotDetailsList;

    type AuctionReference {
        referenceNo : String(30);
    }

    type AuctionReferenceList : array of AuctionReference;

    type StockLotDashboardAuction {
        referenceNo          : String(30);
        uploadedAt           : Timestamp;
        startDateTime        : Timestamp;
        validityEndDateTime  : Timestamp;
        stockType            : String(20);
        invitedDealersCount  : Integer;
        bidsReceived         : Integer;
        status               : db.AuctionStatus;
    }

    type StockLotDashboardAuctions : array of StockLotDashboardAuction;

    type StockLotDashboardStatusCount {
        status : db.AuctionStatus;
        count  : Integer;
    }

    type StockLotDashboardStatusCounts : array of StockLotDashboardStatusCount;

    type StockLotDashboardResult {
        totalBiddings     : Integer;
        openForBidding    : Integer;
        uploadedAuctions  : Integer;
        closedAuctions    : Integer;
        statusCounts      : StockLotDashboardStatusCounts;
        auctions          : StockLotDashboardAuctions;
    }

    type AuctionStockLotDetail {
        ID                  : UUID;
        lotNumber           : String(50);
        status              : db.StockLotStatus;
        uploadBatch_ID      : UUID;
        auction_referenceNo : String(30);
        machine             : String(50);
        sloc                : String(20);
        category            : String(20);
        orderId             : String(20);
        item                : String(10);
        materialNo          : String(20);
        type_code           : String(20);
        packing             : String(50);
        gsm                 : Decimal(13, 3);
        width               : Decimal(13, 3);
        length              : Decimal(13, 3);
        roll_od             : Decimal(13, 3);
        coreType            : String(50);
        rollsPerPack        : Decimal(13, 3);
        net_wt              : Decimal(13, 3);
        age                 : String(40);
        prod_code           : String(50);
        sales_office        : String(50);
        stockType           : String(20);
        stockClass          : String(1);
        aval_qty            : Decimal(13, 3);
        grood_wt            : Decimal(13, 3);
        sto_no              : String(50);
        plant               : String(10);
        description         : String(255);
        bidPrice            : Decimal(15, 2);
        bidQty              : Decimal(13, 3);
        deliveryAddress     : String(255);
        consignee           : String(255);
        createdAt           : Timestamp;
        createdBy           : String(255);
        modifiedAt          : Timestamp;
        modifiedBy          : String(255);
    }

    type AuctionStockLotDetailList : array of AuctionStockLotDetail;

    

    type AuctionStockLotDetails {
        referenceNo         : String(30);
        status              : db.AuctionStatus;
        stockType           : String(20);
        totalInvitedDealers : Integer;
        totalBidsReceived   : Integer;
        stockLots           : AuctionStockLotDetailList;
    }

    entity StockLots as projection on db.StockLots {
        *,
        virtual null as stockType : String(20),
        virtual null as bidPrice : Decimal(15, 2),
        virtual null as bidQty : Decimal(13, 3),
        virtual null as deliveryAddress : String(255),
        virtual null as consignee : String(255)
    };
    entity StockLotBids as projection on db.StockLotBids;
    entity StockLotTypes as projection on db.StockLotTypes{
        code,
        name,
        stockClass
    }
    entity StockLotAuctions as projection on db.StockLotAuctions;
    entity StockLotInvitedDealers as projection on db.StockLotInvitedDealers;

    function getSlotAuction(referenceNo: String(30),
                            customerId: String(40)) returns many AuctionStockLotDetail;

    function getStockLotForDealer(referenceNo: String(30))
        returns many AuctionStockLotDetail;

    function getOpenAuctionReferences(customerId: String(40))
        returns AuctionReferenceList;

    function getOpenAuctionReferencesForDealer()
        returns AuctionReferenceList;

    function getstocklotdashboard() returns StockLotDashboardResult;

    function getAuctionStockLotDetails(referenceNo: String(30))
        returns AuctionStockLotDetails;

  

    action submitBid(referenceNo: String(30),
                     bids: BidInputs) returns BidSubmissionResult;

    action approveBid(referenceNo: String(30),
                      customerId: String(40),
                      stockLotID: UUID) returns BidApprovalResult;

    function exportstocklotbid(referenceNo: String(30)) returns LargeBinary;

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
                               status: db.AuctionStatus) returns LargeBinary;

    function downloadStockLotUploadTemplate() returns LargeBinary;

    action importstocklotbid(referenceNo: String(30),
                          file: LargeString) returns BidSubmissionResult;

    action uploadStockLot(file: LargeString,
                       fileName: String(255),
                       stockType: String(20),
                       invitedDealers: InvitedDealerInputs,
                       plant: String(10),
                       startDateTime: Timestamp,
                       validityEndDateTime: Timestamp) returns UploadResult;

    action previewStockLotUpload(file: LargeString,
                       fileName: String(255),
                       stockType: String(20),
                       invitedDealers: InvitedDealerInputs,
                       plant: String(10),
                       startDateTime: Timestamp,
                       validityEndDateTime: Timestamp)
                       returns StockLotUploadPreviewResult;

    

}
