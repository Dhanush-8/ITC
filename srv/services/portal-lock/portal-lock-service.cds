
using { itc.dealer.PortalLocks as PortalLockEntity } from '../../../db/schema';

service PortalLockService {

    type LockedStatusResponse {
    isLocked       : Boolean;
    startDateTime  : Timestamp;
    endDateTime    : Timestamp;
}

    @readonly
    @requires: 'Claim.PortalLock'
    entity PortalLocks as projection on PortalLockEntity;

    // Create a new portal lock
    @requires: 'Claim.PortalLock'
    action createLock(
        endDateTime : Timestamp,
        remarks     : String(500),
        salesOffice : String(10)
    ) returns PortalLocks;

    // Release an existing portal lock
    @requires: 'Claim.PortalLock'
    action updateLock(
        keyID : UUID
    ) returns PortalLocks;

    // Retrieve portal lock records with optional filters
    @requires: 'Claim.PortalLock'
    function getAllLocks(
        status      : String(20),
        salesOffice : String(10)
    ) returns many PortalLocks;

    // Check whether claim lodging is locked
    function getLockedStatus(
        @Core.OptionalParameter
        salesOffice : String(10)
    ) returns LockedStatusResponse;

}
