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

type ClaimPortalStatus : {
    locked        : Boolean;
    flagID        : UUID;
    startDateTime : Timestamp;
    endDateTime   : Timestamp;
    remarks       : String(500);
};

extend service FinanceService with {

    @readonly
    entity ClaimTypes    as projection on db.ClaimTypes where active = true;

    @readonly
    entity SubClaimTypes as projection on db.SubClaimTypes where active = true;

    entity ClaimFlags    as projection on db.ClaimFlags {
        *,
        virtual null as status : db.ClaimFlagStatus
    } actions {
        action cancel() returns ClaimFlags;
    };

    function getClaims()            returns array of ClaimRow;

    function getClaim(ID : UUID)    returns ClaimRow;

    function getClaimPortalStatus() returns ClaimPortalStatus;

};
