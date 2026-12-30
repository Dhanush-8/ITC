namespace itc.stockbidding;

using {cuid, managed} from '@sap/cds/common';
using {itc.migration.PaperMachine, itc.migration.SubPacking} from './codelists';

type AuctionStatus : String(30) enum {
    UPLOADED = 'UPLOADED';
    OPEN     = 'OPEN';
    CLOSED   = 'CLOSED';
}

type StockLotStatus : String(30) enum {
    OPEN        = 'OPEN';
    IN_PROGRESS = 'IN_PROGRESS';
    APPROVED    = 'APPROVED';
}

/**
 * Upload batch lifecycle:
 * RECEIVED -> VALIDATING -> VALIDATION_FAILED | READY_TO_IMPORT -> COMPLETED | FAILED
 */
entity UploadBatches : cuid, managed {
    fileName     : String(255) not null;
    uploadedBy   : String(255) not null;
    uploadedAt   : Timestamp;
    status       : String(30) not null default 'RECEIVED';
    totalRows    : Integer default 0;
    acceptedRows : Integer default 0;
    rejectedRows : Integer default 0;
    errorMessage : LargeString;
    lots         : Association to many StockLots
                       on lots.uploadBatch = $self;
    errors       : Composition of many StockLotUploadErrors
                       on errors.uploadBatch = $self;
}

entity StockLotAuctions : managed {
    key referenceNo   : String(30) not null;
    uploadedAt        : Timestamp not null;
    startDateTime     : Timestamp;
    validityEndDateTime : Timestamp;
    bidsReceived      : Integer not null default 0;
    status            : AuctionStatus not null default 'UPLOADED';
    stockType         : Association to one StockLotTypes not null;
    uploadBatch       : Association to one UploadBatches not null;
    lots              : Composition of many StockLots
                            on lots.auction = $self;
    invitedDealers    : Composition of many StockLotInvitedDealers
                            on invitedDealers.auction = $self;
}

entity StockLotInvitedDealers : cuid, managed {
    auction      : Association to one StockLotAuctions not null;
    customerId   : String(40) not null;
    customerName : String(120) not null;
    customerEmail : String(255);
}

/**
 * Persist source identifiers used by ITC validation.
 * vbeln + vbelp + age + sloc is the in-file duplicate key.
 */
entity StockLots : cuid, managed {
    lotNumber    : String(50) not null;
    status       : StockLotStatus not null default 'OPEN';
    uploadBatch  : Association to one UploadBatches not null;
    auction      : Association to one StockLotAuctions not null;
    machine      : Association to one PaperMachine;
    machineDescription : String(255);
    bids         : Association to many StockLotBids
                       on bids.stockLot = $self;
    sloc         : String(20) not null;
    category     : String(20);
    orderId      : String(20) not null;
    item         : String(10) not null;
    materialNo   : String(20);
    type_code    : String(20);
    packing      : Association to one SubPacking;

    gsm          : Decimal(13, 3);
    width        : Decimal(13, 3);
    length       : Decimal(13, 3);
    roll_od      : Decimal(13, 3);
    coreType     : String(50);
    rollsPerPack : Decimal(13, 3);
    net_wt       : Decimal(13, 3);
    age          : String(40) not null;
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

entity StockLotBids : managed {
    key invitedDealer : Association to one StockLotInvitedDealers not null;
    key stockLot      : Association to one StockLots not null;
    bidPrice          : Decimal(15, 2) not null;
    bidQty            : Decimal(13, 3) not null;
    deliveryAddress   : String(255) not null;
    consignee         : String(255);
    status            : String(20);
}

/** Immutable snapshot of a bid immediately before it is resubmitted. */
entity StockLotBidHistory : cuid, managed {
    invitedDealer       : Association to one StockLotInvitedDealers not null;
    stockLot            : Association to one StockLots not null;
    bidPrice            : Decimal(15, 2) not null;
    bidQty              : Decimal(13, 3) not null;
    deliveryAddress     : String(255) not null;
    consignee           : String(255);
    status              : String(20);
    originalCreatedAt   : Timestamp;
    originalCreatedBy   : String(255);
    originalModifiedAt  : Timestamp;
    originalModifiedBy  : String(255);
}

/** One row per validation issue; useful for an error report and support trace. */
entity StockLotUploadErrors : cuid, managed {
    uploadBatch : Association to one UploadBatches not null;
    excelRow    : Integer not null;
    fieldName   : String(80);
    errorCode   : String(40) not null;
    message     : String(500) not null;
    sourceValue : String(255);
}

/**
 * Counter key is logically plant + stockClass + businessDate.
 * Allocation must be implemented atomically for the selected database.
 */
entity StockLotNumberRanges {
    key plant        : String(10);
    key stockClass   : String(1);
    key businessDate : Date;
        lastNumber   : Integer not null default 0;
}

/** Values displayed in the Stock Lot upload dropdown. */
entity StockLotTypes : managed {
    key code       : String(20);
        name       : String(100) not null;
        stockClass : String(1) not null;
        active     : Boolean not null default true;
}
