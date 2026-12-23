
"use strict";

/**
 * Extracts the ERP identifier from the incoming request header.
 *
 * @param {object} req - CAP request object
 * @returns {string|null} ERP identifier or null if not provided
 */
function getErp(req) {
    const erp = req?.http?.req?.headers?.["x-erp"];

    return typeof erp === "string" && erp.trim()
        ? erp.trim()
        : null;
}


module.exports = {
    getErp
};
