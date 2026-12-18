using itc.finance as db from '../../../../db/finance-schema';

type PaymentDocumentRow : {
    fileName     : String(255);
    documentType : String(50);
    size         : Integer;
    uploadedOn   : Timestamp;
};

type PaymentRow : {
    ID              : UUID;
    selected        : Boolean;
    refNo           : String(30);
    submittedOn     : Date;
    paymentType     : db.PaymentType;
    instrumentType  : db.InstrumentType;
    instrumentUtrNo : String(50);
    paymentDate     : Date;
    amount          : Decimal(15,2);
    currency        : String(5);
    documentCount   : Integer;
    documents       : array of PaymentDocumentRow;
    status          : db.PaymentStatus;
    lastUpdated     : Timestamp;
    remarks         : String(500);
};

service FinanceService {

    entity Payments         as projection on db.Payments {
        *,
        virtual null as documentCount : Integer
    };

    function getPayments() returns array of PaymentRow;

    function getPayment(ID: UUID) returns PaymentRow;

}
