using {
    itc.ZDEALER_PORTAL_SRV as erp
} from '../../external/ZDEALER_PORTAL_SRV';

service CustomerService {

    entity Customers as projection on erp.ZDEALER_PORTAL_SRV.CustomerSet;

    entity Plants as projection on erp.ZDEALER_PORTAL_SRV.PlantSet;

    entity Materials as projection on erp.ZDEALER_PORTAL_SRV.MaterialSet;
    
    entity Converting_Partners as projection on erp.ZDEALER_PORTAL_SRV.Converting_PatnerSet;

    entity Business_AreaSet as projection on erp.ZDEALER_PORTAL_SRV.Business_AreaSet;

}