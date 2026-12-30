"use strict";

const cds = require("@sap/cds");
const { reject } = require("./errors");
const PORTAL_STRINGS = require("../../../utils/constants/zdealer-portal-strings");
const { SERVICES, SCOPES, CUSTOMER_ERRORS } = require("../../../utils/constants/finance-strings");

const { SELECT } = cds.ql;

const getOwnCustomerId = async (req) => {
    if (req.user.is(SCOPES.ALL_CUSTOMERS)) return null;

    const portal = await cds.connect.to(SERVICES.DEALER_PORTAL);
    const customer = await portal.send(PORTAL_STRINGS.EVENTS.GET_LOGGED_IN_USER_CUSTOMER_ID, {});
    const customerId = String(customer?.customerId ?? "").trim();
    if (!customerId) return reject(req, CUSTOMER_ERRORS.NOT_RESOLVED);

    return customerId;
};

const addCustomerFilter = (query, path, customerId) => {
    let select = query.SELECT;
    while (select.from?.SELECT) select = select.from.SELECT;

    const ownerFilter = [{ ref: path }, "=", { val: customerId }];
    select.where = select.where?.length
        ? [{ xpr: select.where }, "and", ...ownerFilter]
        : ownerFilter;
};

const restrictReads = (srv, paths) => {
    for (const [entity, path] of Object.entries(paths)) {
        srv.before("READ", entity, async (req) => {
            const customerId = await getOwnCustomerId(req);
            if (customerId) addCustomerFilter(req.query, path, customerId);
        });
    }
};

const restrictInput = (srv, params) => {
    for (const [event, param] of Object.entries(params)) {
        srv.before(event, async (req) => {
            const customerId = await getOwnCustomerId(req);
            if (!customerId) return;

            const input = req.data[param] || {};
            const requested = String(input.customer ?? "").trim();
            if (requested && requested !== customerId) {
                return reject(req, CUSTOMER_ERRORS.MISMATCH, `${param}/customer`);
            }
            req.data[param] = { ...input, customer: customerId };
        });
    }
};

const restrictDocuments = (srv, { documents, parent, parentEntity, customerField, notFound }) => {
    srv.before(["CREATE", "UPDATE"], documents, async (req) => {
        const customerId = await getOwnCustomerId(req);
        if (!customerId) return;

        if (req.event === "UPDATE") {
            const owned = await SELECT.one.from(req.subject).columns("ID")
                .where([{ ref: [parent, "customer"] }, "=", { val: customerId }]);
            if (!owned) return reject(req, CUSTOMER_ERRORS.DOCUMENT_NOT_FOUND);
        }

        const parentIDs = [req.data[`${parent}_ID`], req.data[parent]?.ID].filter(Boolean);
        for (const ID of parentIDs) {
            const owned = await SELECT.one.from(parentEntity).columns("ID")
                .where({ ID, [customerField]: customerId });
            if (!owned) return reject(req, notFound(ID), `${parent}_ID`);
        }
    });
};

module.exports = { getOwnCustomerId, restrictReads, restrictInput, restrictDocuments };
