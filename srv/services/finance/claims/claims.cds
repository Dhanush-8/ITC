using itc.finance as db from '../../../../db/finance-schema';
using { FinanceService } from '../finance-service';

type ClaimRow : {
    ID            : UUID;
    selected      : Boolean;
    claimNumber   : String(30);
    claimYear     : Integer;
    claimType     : String(50);
    subClaimType  : String(50);
    invoiceNumber : String(30);
    docDate       : Date;
    businessArea  : String(50);
    consignee     : String(255);
    claimValue    : Decimal(15,2);
    currency      : String(5);
    status        : String(30);
};

type ClaimInvoiceSearch : {
    customer          : String(255);
    claimType         : String(2);
    subClaimType      : String(2);
    businessArea      : String(50);
    consignee         : String(50);
    docDateFrom       : Date;
    docDateTo         : Date;
    invoiceNumbers    : array of String(30);
    gstInvoiceNumbers : array of String(30);
    invoicingLocation : String(100);
    product           : String(40);
    inProcessClaims   : Boolean;
};

type ClaimInvoiceRow : {
    businessArea      : String(50);
    invoicingLocation : String(100);
    docNo             : String(30);
    deliveryNo        : String(30);
    itemNo            : String(10);
    complaintRefNo    : String(50);
    docDate           : Date;
    paymentStatus     : String(20);
    consignee         : String(50);
    product           : String(40);
    staxType          : String(10);
    claimStatus       : String(50);
    relaunch          : Boolean;
    recentRejected    : Boolean;
    gstInvoiceNo      : String(30);
    invAmount         : Decimal(15,2);
    invQty            : Decimal(13,3);
    claimHistory      : Decimal(13,3);
    claimQty          : Decimal(13,3);
    claimBasis        : String(30);
    crmRefNo          : String(50);
};

type ClaimItemInput : {
    businessArea      : String(50);
    invoicingLocation : String(100);
    invoiceNo         : String(30);
    gstInvoiceNo      : String(30);
    deliveryNo        : String(30);
    itemNo            : String(10);
    invoiceDate       : Date;
    invoiceAmount     : Decimal(15,2);
    invoiceQty        : Decimal(15,6);
    claimHistory      : Decimal(13,3);
    product           : String(40);
    claimQty          : Decimal(15,6);
    claimBasis        : String(30);
    amount            : Decimal(15,2);
    consignee         : String(50);
    crmRefNo          : String(50);
    cenvat            : Boolean;
    otherCharges      : Decimal(15,2);
    claimValue        : Decimal(15,2);
    customerName      : String(30);
    shipToName        : String(30);
    salesOrg          : String(4);
    businessPlace     : String(4);
    salesOffice       : String(4);
    plant             : String(4);
    billingType       : String(4);
    invoiceType       : String(1);
    salesUnit         : String(3);
    actualUnit        : String(3);
    netValue          : Decimal(15,2);
    staxType          : String(4);
};

type ClaimDocumentInput : {
    fileName  : String(255);
    mediaType : String(100);
    content   : LargeString;
};

type ClaimInput : {
    customer           : String(255);
    claimType          : String(2);
    subClaimType       : String(2);
    businessArea       : String(50);
    debitNoteNo        : String(30);
    debitNoteDate      : Date;
    debitNoteAmount    : Decimal(15,2);
    debitNoteAmountGst : Decimal(15,2);
    remarks            : String(1000);
    items              : array of ClaimItemInput;
    documents          : array of ClaimDocumentInput;
};

type SubmittedClaimDocument : {
    ID            : UUID;
    fileName      : String(255);
    dmsDocumentID : String(100);
    uploaded      : Boolean;
};

type SubmitClaimResult : {
    ID          : UUID;
    claimNo     : String(30);
    claimYear   : String(4);
    status      : db.ClaimStatus;
    totalAmount : Decimal(15,2);
    documents   : array of SubmittedClaimDocument;
};

annotate FinanceService with @cds.server.body_parser.limit: '42mb';

extend service FinanceService with {

    @readonly
    entity ClaimTypes    as projection on db.ClaimTypes where active = true;

    @readonly
    entity SubClaimTypes as projection on db.SubClaimTypes where active = true;

    @requires: 'Claim.Read'
    function getClaims()            returns array of ClaimRow;

    @requires: 'Claim.Read'
    function getClaim(ID : UUID)    returns ClaimRow;

    @requires: 'Claim.Read'
    @readonly
    entity Claims         as projection on db.Claims;

    @requires: 'Claim.Read'
    @readonly
    entity ClaimItems     as projection on db.ClaimItems;

    @restrict: [
        { grant: 'READ', to: 'Claim.Read' },
        { grant: ['CREATE', 'UPDATE'], to: 'Claim.Submit' }
    ]
    entity ClaimDocuments as projection on db.ClaimDocuments;

    @requires: 'Claim.Submit'
    action searchClaimInvoices(criteria : ClaimInvoiceSearch) returns array of ClaimInvoiceRow;

    // @requires: 'Claim.Submit'
    action submitClaim(claim : ClaimInput)                     returns SubmitClaimResult;

};
