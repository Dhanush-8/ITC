using {
    ZDEALER_PORTAL_SRV as erp
} from '../../external/ZDEALER_PORTAL_SRV';

service zdealerportalService {

    type LoggedInUserCustomer {
        customerId : String(40);
    }

    function getLoggedInUserCustomerId() returns LoggedInUserCustomer;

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

    entity Simulate_ord_headSet as projection on erp.Simulate_ord_headSet;

    entity Bapi_retSet as projection on erp.Bapi_retSet;

    entity Simulate_ord_condition_exSet as projection on erp.Simulate_ord_condition_exSet;

    entity OrderItemdataSet as projection on erp.OrderItemdataSet;

    entity OrderPatnerSet as projection on erp.OrderPatnerSet;

    entity Claim_ScreenSet as projection on erp.Claim_ScreenSet;

    entity Sim_cond_dataSet as projection on erp.Sim_cond_dataSet;

    entity Comp_statusSet as projection on erp.Comp_statusSet;

    entity Material_sheet_invSet as projection on erp.Material_sheet_invSet;
}