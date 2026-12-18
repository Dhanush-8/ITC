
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

// -----------------------------------------------------
// Finance Service
// -----------------------------------------------------

extend service FinanceService with {

    // Payment entity projection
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

        virtual null as documentCount : Integer
    };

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
