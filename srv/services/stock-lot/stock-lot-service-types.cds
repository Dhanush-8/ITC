namespace itc.stockbidding.types;

using { itc.stockbidding as db } from '../../../db/stock-lot';

// Upload payload and response types
type InvitedDealerInput {
    customerId    : String(40);
    customerName  : String(120);
    customerEmail : String(255);
}

type InvitedDealerInputs : array of InvitedDealerInput;

type UploadValidationError {
    excelRow    : Integer;
    fieldName   : String(80);
    errorCode   : String(40);
    message     : String(500);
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
    excelRow     : Integer;
    lotNumber    : String(50);
    status       : db.StockLotStatus;
    machine      : String(50);
    machineCode  : String(50);
    machineDescription : String(255);
    sloc         : String(20);
    category     : String(20);
    orderId      : String(20);
    item         : String(10);
    materialNo   : String(20);
    type_code    : String(20);
    packing      : String(50);
    packingCode  : String(50);
    gsm          : Decimal(13, 3);
    width        : Decimal(13, 3);
    length       : Decimal(13, 3);
    roll_od      : Decimal(13, 3);
    coreType     : String(50);
    rollsPerPack : Decimal(13, 3);
    net_wt       : Decimal(13, 3);
    age          : String(40);
    prod_code    : String(50);
    sales_office : String(50);
    stockClass   : String(1);
    aval_qty     : Decimal(13, 3);
    grood_wt     : Decimal(13, 3);
    sto_no       : String(50);
    plant        : String(10);
    description  : String(255);
    floorPrice   : Decimal(15, 2);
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

// Bid payload and response types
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
    referenceNo  : String(30);
    bidsReceived : Integer;
    results      : array of BidSubmissionItemResult;
}

type BidApprovalResult {
    referenceNo : String(30);
    customerId  : String(40);
    stockLotID  : UUID;
    status      : String(20);
    emailSent   : Boolean;
}

// Reviewer response types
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
    bids                : ReviewerCustomerAuctionBidsList;
    totalInvitedDealers : Integer;
    totalBidsReceived   : Integer;
    status              : db.AuctionStatus;
    stockType           : String(20);
    validityEndDateTime : Timestamp;
}

// Auction reference, dashboard, and lot detail response types
type AuctionReference {
    referenceNo : String(30);
}

type AuctionReferenceList : array of AuctionReference;

type StockLotDashboardAuction {
    referenceNo         : String(30);
    uploadedAt          : Timestamp;
    startDateTime       : Timestamp;
    validityEndDateTime : Timestamp;
    stockType           : String(20);
    invitedDealersCount : Integer;
    bidsReceived        : Integer;
    status              : db.AuctionStatus;
}

type StockLotDashboardAuctions : array of StockLotDashboardAuction;

type StockLotDashboardStatusCount {
    status : db.AuctionStatus;
    count  : Integer;
}

type StockLotDashboardStatusCounts : array of StockLotDashboardStatusCount;

type StockLotDashboardResult {
    totalBiddings    : Integer;
    openForBidding   : Integer;
    uploadedAuctions : Integer;
    closedAuctions   : Integer;
    statusCounts     : StockLotDashboardStatusCounts;
    auctions         : StockLotDashboardAuctions;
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
