namespace itc.finance;

using {cuid, managed} from '@sap/cds/common';

type PaymentType : String(30) enum {
    ADVANCE     = 'Advance';
    INVOICE     = 'Invoice';
    ADJUSTMENT  = 'Adjustment';
    CREDIT_NOTE = 'Credit Note';
    DEBIT_NOTE  = 'Debit Note';
}

type InstrumentType : String(30) enum {
    RTGS          = 'RTGS';
    NEFT          = 'NEFT';
    UPI           = 'UPI';
    CHEQUE        = 'Cheque';
    DD            = 'Demand Draft';
    BANK_TRANSFER = 'Bank Transfer';
    ADJUSTMENT    = 'Adjustment';
}

type PaymentStatus : String(20) enum {
    DRAFT     = 'Draft';
    SUBMITTED = 'Submitted';
    PENDING   = 'Pending';
    APPROVED  = 'Approved';
    REJECTED  = 'Rejected';
}


entity PaymentTypes {
    key code        : String(30);
        description : String(100) not null;
        active      : Boolean not null default true;
}

entity ClaimTypes {
    key code        : String(2);
        description : String(100) not null;
        active      : Boolean not null default true;
        subTypes    : Composition of many SubClaimTypes
                          on subTypes.claimType = $self;
}

entity SubClaimTypes {
    key claimType   : Association to one ClaimTypes;
    key code        : String(2);
        description : String(100) not null;
        active      : Boolean not null default true;
}

entity Payments : cuid, managed {
    refNo           : String(30);
    customer        : String(255) not null;
    paymentType     : Association to one PaymentTypes not null;
    instrumentType  : InstrumentType not null;
    instrumentUtrNo : String(50);
    paymentDate     : Date not null;
    submittedOn     : Date;
    amount          : Decimal(15, 2) not null;
    currency        : String(5) default 'INR';
    status          : PaymentStatus not null default 'Pending';
    remarks         : String(500);
    documents       : Composition of many PaymentDocuments on documents.payment = $self;
}

entity PaymentDocuments : cuid, managed {
    payment      : Association to one Payments not null;
    fileName     : String(255) not null;
    documentType : String(50);
    mediaType    : String(100);
    size         : Integer;
    content      : LargeBinary @Core.MediaType: mediaType;
}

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
