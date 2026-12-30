const cds = require("@sap/cds");
const STRING = require("../../utils/constants/codelist-strings");
const { filterPlantPackingOptions } = require("./lib/plant-packing-options");

module.exports = cds.service.impl(function () {
    const { Order_enquiry_packing_type } = this.entities;
    const { PackingType, PaperMachine, SubPacking } = cds.entities("itc.migration");

    this.on(STRING.EVENTS.GET_PACKING_TYPES_BY_MATERIAL_CODE, async (req) => {
        const materialCode = String(req.data.materialCode ?? "").trim();
        if (!materialCode) {
            return req.reject(400, STRING.ERRORS.MATERIAL_CODE_REQUIRED);
        }

        const prefix = materialCode.charAt(0).toUpperCase();
        console.log(`Material code prefix: ${prefix}`);
        if (prefix !== "S" && prefix !== "R" && prefix !== "B") {
            return [];
        }

        const packingTypes = await cds.ql.SELECT.from(Order_enquiry_packing_type);
        
        return packingTypes
            .filter(({ code }) =>
                String(code ?? "")
                    .toUpperCase()
                    .startsWith(prefix),
            )
            .map(({ code, description }) => ({ code, description }));
    });

    this.on(STRING.EVENTS.GET_PLANT_PACKING_DROPDOWN_OPTIONS, async (req) => {
        const [packingTypes, paperMachines, subPackings] = await Promise.all([
            cds.ql.SELECT.from(PackingType)
                .columns("code", "description")
                .orderBy("code"),
            cds.ql.SELECT.from(PaperMachine)
                .columns("code", "description")
                .orderBy("code"),
            cds.ql.SELECT.from(SubPacking)
                .columns("code", "description")
                .orderBy("code"),
        ]);

        return filterPlantPackingOptions({
            materialCode: req.data.materialCode,
            plant: req.data.plant,
            packingType: req.data.packingType,
            packingTypes,
            paperMachines,
            subPackings,
        });
    });
});
