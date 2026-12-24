const cds = require("@sap/cds");
const STRING = require("../../utils/constants/codelist-strings");

module.exports = cds.service.impl(function () {
    const { Order_enquiry_packing_type } = this.entities;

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
});
