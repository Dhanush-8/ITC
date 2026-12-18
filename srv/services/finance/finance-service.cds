using itc.finance as db from '../../../db/finance-schema';
using { ZDEALER_PORTAL_SRV as erp } from '../../external/ZDEALER_PORTAL_SRV';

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

type ClaimPortalStatus : {
    locked        : Boolean;
    flagID        : UUID;
    startDateTime : Timestamp;
    endDateTime   : Timestamp;
    remarks       : String(500);
};

service FinanceService {

    @readonly
    entity PaymentTypes     as projection on db.PaymentTypes where active = true;

    @readonly
    entity ClaimTypes       as projection on db.ClaimTypes where active = true;

    @readonly
    entity SubClaimTypes    as projection on db.SubClaimTypes where active = true;

    @readonly
    entity BusinessAreas    as projection on erp.Business_AreaSet {
        key Busi_Area as code,
            Desc      as description
    };

    function getInvoiceStatuses() returns array of InvoiceStatusRow;

    function getInvoiceStatus(ID: UUID) returns InvoiceStatusRow;

    function getClaims() returns array of ClaimRow;

    function getClaim(ID: UUID) returns ClaimRow;

    entity ClaimFlags       as projection on db.ClaimFlags {
        *,
        virtual null as status : db.ClaimFlagStatus
    } actions {
        action cancel() returns ClaimFlags;
    };

    function getClaimPortalStatus() returns ClaimPortalStatus;

}
