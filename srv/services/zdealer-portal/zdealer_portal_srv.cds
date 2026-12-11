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

}