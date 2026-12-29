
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

    instrumentAmount   : Decimal(15, 2);
    draweeBank         : String(100);
    depositingBank     : String(100);
    tds194Q            : Decimal(15, 2) default 0;
    tds194A            : Decimal(15, 2) default 0;
    lateReason         : String(500);
    remarks            : String(500);

    items              : Composition of many PaymentItems
        on items.payment = $self;

    documents          : Composition of many PaymentDocuments
        on documents.payment = $self;
}

entity PaymentItems : cuid {
    payment       : Association to one Payments not null;
    businessArea  : String(10);
    sapDocType    : String(10);
    docType       : String(50);
    docNo         : String(30) not null;
    invoiceNo     : String(30);
    docDate       : Date;
    dueDate       : Date;
    paymentTerm   : String(10);
    docAmount     : Decimal(15, 2);
    balanceAmount : Decimal(15, 2) not null;
    referenceNo   : String(50);
    claimAmount   : Decimal(15, 2) default 0;
    tds           : Decimal(15, 2) default 0;
    tdsBase       : Decimal(15, 2) default 0;
    tdsAmount     : Decimal(15, 2) default 0;
    balancePayable : Decimal(15, 2);
    overdue       : Boolean default false;
    remarks       : String(500);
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

type ClaimStatus : String(20) enum {
    PENDING  = 'Pending';
    APPROVED = 'Approved';
    REJECTED = 'Rejected';
}

entity Claims : cuid, managed {
    claimNo            : String(30);
    customer           : String(255) not null;
    claimType          : Association to one ClaimTypes not null;
    subClaimType       : String(2) not null;
    businessArea       : String(50) not null;
    submittedOn        : Date;
    totalAmount        : Decimal(15, 2) not null;
    currency           : String(5) default 'INR';
    status             : ClaimStatus not null default 'Pending';
    debitNoteNo        : String(30);
    debitNoteDate      : Date;
    debitNoteAmount    : Decimal(15, 2);
    debitNoteAmountGst : Decimal(15, 2);
    remarks            : String(1000);
    items              : Composition of many ClaimItems on items.claim = $self;
    documents          : Composition of many ClaimDocuments on documents.claim = $self;
}

entity ClaimItems : cuid {
    claim             : Association to one Claims not null;
    businessArea      : String(50);
    invoicingLocation : String(100);
    invoiceNo         : String(30) not null;
    gstInvoiceNo      : String(30);
    deliveryNo        : String(30);
    itemNo            : String(10) not null;
    invoiceDate       : Date;
    invoiceAmount     : Decimal(15, 2);
    invoiceQty        : Decimal(15, 6);
    claimHistory      : Decimal(13, 3);
    product           : String(40);
    claimQty          : Decimal(15, 6);
    claimBasis        : String(30);
    amount            : Decimal(15, 2);
    consignee         : String(50);
    crmRefNo          : String(50);
    cenvat            : Boolean default false;
    otherCharges      : Decimal(15, 2) default 0;
    claimValue        : Decimal(15, 2) not null;
}

entity ClaimDocuments : cuid, managed {
    claim     : Association to one Claims not null;
    fileName  : String(255) not null;
    mediaType : String(100);
    size      : Integer;
    content   : LargeBinary @Core.MediaType: mediaType;

    @readonly dmsDocumentID      : String(100);
    @readonly dmsDocumentType    : String(10);
    @readonly dmsDocumentPart    : String(10);
    @readonly dmsDocumentVersion : String(10);
}
