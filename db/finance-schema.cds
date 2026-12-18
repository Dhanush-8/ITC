
namespace itc.finance;

using { cuid, managed } from '@sap/cds/common';

// -----------------------------------------------------
// Payment Master Data
// -----------------------------------------------------

entity PaymentTypes {
    key code        : String(30);
        description : String(100) not null;
        active      : Boolean not null default true;
}

// -----------------------------------------------------
// Claim Master Data
// -----------------------------------------------------

entity ClaimTypes {
    key code        : String(2);
        description : String(100) not null;
        active      : Boolean not null default true;

        subTypes : Composition of many SubClaimTypes
            on subTypes.claimType = $self;
}

entity SubClaimTypes {
    key claimType   : Association to one ClaimTypes;
    key code        : String(2);
        description : String(100) not null;
        active      : Boolean not null default true;
}

// -----------------------------------------------------
// Payment Types
// -----------------------------------------------------

type InstrumentType : String(30) enum {
    RTGS          = 'RTGS';
    NEFT          = 'NEFT';
    UPI           = 'UPI';
    CHEQUE        = 'Cheque';
    DD            = 'Demand Draft';
    BANK_TRANSFER = 'Bank Transfer';
    ADJUSTMENT    = 'Adjustment';
}

// -----------------------------------------------------
// Payments
// -----------------------------------------------------

entity Payments : cuid, managed {
    paymentReferenceNo : String(30);

    customerId         : String(255) not null;

    paymentType        : Association to one PaymentTypes not null;

    instrumentType     : InstrumentType not null;
    instrumentUtrNo    : String(50);

    paymentDate        : Date not null;
    submittedOn        : Date;

    paymentAmount      : Decimal(15, 2) not null;
    currencyCode       : String(5) default 'INR';

    documents          : Composition of many PaymentDocuments
        on documents.payment = $self;
}

// -----------------------------------------------------
// Payment Documents
// -----------------------------------------------------

entity PaymentDocuments : cuid, managed {
    payment      : Association to one Payments not null;

    fileName     : String(255) not null;
    documentType : String(50);
    mediaType    : String(100);
    fileSize     : Integer;

    content      : LargeBinary @Core.MediaType: mediaType;
}

// -----------------------------------------------------
// Claim Flags
// -----------------------------------------------------

type ClaimFlagStatus : String(20) enum {
    SCHEDULED = 'Scheduled';
    ACTIVE    = 'Active';
    EXPIRED   = 'Expired';
    CANCELLED = 'Cancelled';
}

entity ClaimFlags : cuid, managed {
    startDateTime : Timestamp not null;
    endDateTime   : Timestamp not null;
    remarks       : String(500) not null;
    cancelled     : Boolean default false;
}
