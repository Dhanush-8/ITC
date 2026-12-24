namespace itc.dealer;

using {cuid, managed} from '@sap/cds/common';

entity Favourites : cuid, managed {
    userId             : String(255) not null;
    moduleName         : String(80) not null;
    favouriteName      : String(100) not null;

    customerId         : String(40);
    customerName       : String(120);
    materialNumber     : String(40);
    packingType        : String(50);
    reelInnerDiameter  : Decimal(10, 2);
    reelOuterDiameter  : Decimal(10, 2);
    width              : Decimal(10, 2);
    length             : Decimal(10, 2);
    orderQuantity      : Decimal(15, 3);
    endUseSegment      : String(100);
    convertingPartner  : String(30);
    orderMethod        : String(30);
    loadingPattern     : String(30);
    consignee          : String(120);
    poNumber           : String(40);
    poDate             : Date;
    fullTruck          : Boolean;
    vehiclePreference  : String(50);
}