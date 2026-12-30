namespace itc.dealer;

using {cuid, managed} from '@sap/cds/common';
using {itc.migration.sales_innerDiameter_Data} from './codelists';
using {itc.migration.sale_order_location} from './codelists';

entity Favourites : cuid, managed {
    userId             : String(255) not null;
    moduleName         : String(80) not null;
    favouriteName      : String(100) not null;

    customerId         : String(40);
    customerName       : String(120);
    materialNumber     : String(40);
    packingType        : String(50);
    reelInnerDiameter  : Association to one sales_innerDiameter_Data;
    reelOuterDiameter  : Decimal(10, 2);
    saleOrderLocation  : Association to one sale_order_location;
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
    materialDescription : String(255);
}