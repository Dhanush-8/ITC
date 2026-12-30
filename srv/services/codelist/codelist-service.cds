using itc.migration as db from '../../../db/codelists';

service CodeListService  {

    type PackingTypeOption {
        code        : String(50);
        description : String(255);
    }

    type PlantPackingDropdownOptions {
        packingTypes  : array of PackingTypeOption;
        paperMachines : array of PackingTypeOption;
        subPackings   : array of PackingTypeOption;
    }

    function getPackingTypesByMaterialCode(materialCode : String(40)) returns array of PackingTypeOption;
    function getPlantPackingDropdownOptions(
        @Core.OptionalParameter: true materialCode : String(40),
        @Core.OptionalParameter: true plant : String(10),
        @Core.OptionalParameter: true packingType : String(50)
    ) returns PlantPackingDropdownOptions;

    @readonly entity Coasts       as projection on db.Coasts;
    @readonly entity Coret        as projection on db.Coret;
    @readonly entity PackingType  as projection on db.PackingType;
    @readonly entity PaperMachine as projection on db.PaperMachine;
    @readonly entity SubPacking   as projection on db.SubPacking;
    @readonly entity Cwtbs        as projection on db.Cwtbs;
    @readonly entity Dblwidth     as projection on db.Dblwidth;
    @readonly entity Fshbs        as projection on db.Fshbs;
    @readonly entity PalletHeight as projection on db.PalletHeight;
    @readonly entity Pallettype   as projection on db.Pallettype;
    @readonly entity Revw         as projection on db.Revw;
    @readonly entity Secpack      as projection on db.Secpack;
    @readonly entity Location     as projection on db.Location;
    @readonly entity sale_order_location as projection on db.sale_order_location;
    @readonly entity sale_order_method as projection on db.sale_order_method;
    @readonly entity sale_order_type as projection on db.sale_order_type;
    @readonly entity sales_innerDiameter_Data as projection on db.sales_innerDiameter_Data;
    @readonly entity Order_enquiry_packing_type as projection on db.Order_enquiry_packing_type;
}
