using {
    ZDEALER_PORTAL_SRV as erp
} from '../../external/ZDEALER_PORTAL_SRV';

service zdealerportalService {

    entity Customers as projection on erp.CustomerSet;

    entity Plants as projection on erp.PlantSet;

    entity Materials as projection on erp.MaterialSet;
    
    entity Converting_Partners as projection on erp.Converting_PatnerSet;

    entity Business_AreaSet as projection on erp.Business_AreaSet;

    entity Sales_DocumentSet as projection on erp.Sales_DocumentSet;

    entity User_DetailsSet as projection on erp.User_DetailsSet;

    entity SO_HeaderSet as projection on erp.SO_HeaderSet;

    entity SO_ItemSet as projection on erp.SO_ItemSet;

    entity Sal_Ord_HeaderSet as projection on erp.Sal_Ord_HeaderSet;

    entity Sal_Ord_ItemSet as projection on erp.Sal_Ord_ItemSet;

    entity ConsigneeSet as projection on erp.ConsigneeSet;

    entity Delivery_AddSet as projection on erp.Delivery_AddSet;
}