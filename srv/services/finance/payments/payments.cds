
using itc.finance as db from '../../../../db/finance-schema';
using { FinanceService } from '../finance-service';

// -----------------------------------------------------
// Payment Document Response
// -----------------------------------------------------

type PaymentDocumentRow : {
    ID           : UUID;
    fileName     : String(255);
    documentType : String(50);
    mediaType    : String(100);
    fileSize     : Integer;
    uploadedOn   : Timestamp;
};

// -----------------------------------------------------
// Payment Response
// -----------------------------------------------------

type PaymentRow : {
    ID              : UUID;
    selected        : Boolean;

    refNo           : String(30);
    customer        : String(255);

    submittedOn     : Date;
    paymentType     : String(100);

    instrumentType  : db.InstrumentType;
    instrumentUtrNo : String(50);

    paymentDate     : Date;
    amount          : Decimal(15,2);
    currency        : String(5);

    documentCount   : Integer;
    documents       : array of PaymentDocumentRow;

    status          : String(20);

    lastUpdated     : Timestamp;
};

type OpenItemSearch : {
    customer    : String(255);
    paymentType : String(30);
    docDateFrom : Date;
    docDateTo   : Date;
    dueDateFrom : Date;
    dueDateTo   : Date;
    docNo       : String(30);
    overdueDays : Integer;
    referenceNo : String(50);
    docTypes    : array of String(50);
};

type OpenItemRow : {
    customer      : String(255);
    businessArea  : String(10);
    sapDocType    : String(10);
    docType       : String(50);
    docNo         : String(30);
    invoiceNo     : String(30);
    docDate       : Date;
    dueDate       : Date;
    paymentTerm   : String(10);
    docAmount     : Decimal(15, 2);
    balanceAmount : Decimal(15, 2);
    referenceNo   : String(50);
    claimAmount   : Decimal(15, 2);
    tds           : Decimal(15, 2);
    tdsBase       : Decimal(15, 2);
    tdsAmount     : Decimal(15, 2);
    balancePayable : Decimal(15, 2);
    overdue       : Boolean;
    overdueDays   : Integer;
};

type PaymentItemInput : {
    businessArea  : String(10);
    sapDocType    : String(10);
    docType       : String(50);
    docNo         : String(30);
    invoiceNo     : String(30);
    docDate       : Date;
    dueDate       : Date;
    paymentTerm   : String(10);
    docAmount     : Decimal(15, 2);
    balanceAmount : Decimal(15, 2);
    referenceNo   : String(50);
    claimAmount   : Decimal(15, 2);
    tds           : Decimal(15, 2);
    tdsBase       : Decimal(15, 2);
    tdsAmount     : Decimal(15, 2);
    overdue       : Boolean;
    remarks       : String(500);
};

type PaymentInput : {
    customer         : String(255);
    paymentType      : String(30);
    instrumentType   : db.InstrumentType;
    instrumentNumber : String(50);
    instrumentAmount : Decimal(15, 2);
    draweeBank       : String(100);
    depositingBank   : String(100);
    tds194Q          : Decimal(15, 2);
    tds194A          : Decimal(15, 2);
    paymentDate      : Date;
    lateReason       : String(500);
    remarks          : String(500);
    items            : array of PaymentItemInput;
};

type SubmitPaymentResult : {
    ID     : UUID;
    refNo  : String(30);
    amount : Decimal(15, 2);
};

// -----------------------------------------------------
// Finance Service
// -----------------------------------------------------

extend service FinanceService with {

    // Payment entity projection
    @requires: 'Payment.Read'
    @readonly
    entity Payments as projection on db.Payments {
        key ID,

        paymentReferenceNo as refNo,
        customerId         as customer,

        paymentType,
        paymentType.code        as paymentTypeCode,
        paymentType.description as paymentTypeDescription,

        instrumentType,
        instrumentUtrNo,

        paymentDate,
        submittedOn,

        paymentAmount as amount,
        currencyCode  as currency,

        createdAt,
        modifiedAt   as lastUpdated,

        documents,
        items,

        virtual null as documentCount : Integer
    };

    @requires: 'Payment.Read'
    @readonly
    entity PaymentItems as projection on db.PaymentItems;

    @restrict: [
        { grant: 'READ', to: 'Payment.Read' },
        { grant: ['CREATE', 'UPDATE'], to: 'Payment.Initiate' }
    ]
    entity PaymentDocuments as projection on db.PaymentDocuments;

    @requires: 'Payment.Initiate'
    action searchOpenItems(criteria : OpenItemSearch) returns array of OpenItemRow;

    @requires: 'Payment.Initiate'
    action submitPayment(payment : PaymentInput) returns SubmitPaymentResult;

    @requires: 'Payment.Read'
    // Retrieve payments with optional filters
    function getPayments(
        customer          : String(255),
        paymentType       : String(30),
        submittedDate     : Date,
        paymentDate       : Date,
        status            : String(20)
    ) returns array of PaymentRow;

    @requires: 'Payment.Read'
    // Retrieve a single payment by ID
    function getPayment(
        ID : UUID
    ) returns PaymentRow;

};
