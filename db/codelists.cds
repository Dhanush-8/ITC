namespace itc.migration;

/**
 * Code lists migrated from the SimpleType definitions in db/migration/source.
 * One table per source file; seed data lives in db/data/itc.migration-<Entity>.csv.
 * Every source type has prefix 'com.itc.pspd' and built-in type 'string'.
 */
aspect CodeList {
    key code        : String(50);
        description : String(255);
}

/** Source: coastsd.gsimpletype (type name 'coasts') */
entity Coasts       : CodeList {}

/** Source: coret.gsimpletype */
entity Coret        : CodeList {}

entity PackingType  : CodeList {}

entity PaperMachine : CodeList {}

entity SubPacking   : CodeList {}

/** Source: cwtbs.gsimpletype */
entity Cwtbs        : CodeList {}

/** Source: dblwidth.gsimpletype */
entity Dblwidth     : CodeList {}

/** Source: fshbs.gsimpletype */
entity Fshbs        : CodeList {}

/** Source: palletHeight.gsimpletype */
entity PalletHeight : CodeList {}

/** Source: pallettype.gsimpletype */
entity Pallettype   : CodeList {}

/** Source: revw.gsimpletype */
entity Revw         : CodeList {}

/** Source: secpack.gsimpletype */
entity Secpack      : CodeList {}

entity Location     : CodeList {}

entity sale_order_location : CodeList {}

entity sale_order_method : CodeList {}

entity sale_order_type : CodeList {}

entity sales_innerDiameter_Data : CodeList {}

entity Order_enquiry_packing_type : CodeList {}
