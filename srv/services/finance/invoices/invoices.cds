using { FinanceService } from '../finance-service';

type InvoiceStatusRow : {
    ID                : UUID;
    selected          : Boolean;
    invoiceNo         : String(30);
    customer          : String(255);
    docNo             : String(30);
    docTypeName       : String(100);
    partialSettlement : Boolean;
    docType           : String(20);
    docDate           : Date;
    dueDate           : Date;
    paymentTerm       : String(100);
    docAmount         : Decimal(15,2);
    balanceAmount     : Decimal(15,2);
    currency          : String(5);
    overdue           : Integer;
};

extend service FinanceService with {

    @requires: 'Invoice.Read'
    function getInvoiceStatuses()        returns array of InvoiceStatusRow;

    @requires: 'Invoice.Read'
    function getInvoiceStatus(ID : UUID) returns InvoiceStatusRow;

};
