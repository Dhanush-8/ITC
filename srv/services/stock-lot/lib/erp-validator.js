const { fetchSalesOrders } = require("../integrations/erp-service");

function getUniqueOrders(rows) {

    return [
        ...new Set(
            rows
                .map(row => row.orderId)
                .filter(Boolean)
                .map(value => String(value).trim())
        )
    ];
}

function normalizeItem(value) {

    // Treat 10 and 000010 as the same SAP item number
    return String(value ?? "").trim().replace(/^0+(?=\d)/, "");
}

async function validateERPOrders(rows) {

    const orderNumbers = getUniqueOrders(rows);

    if (orderNumbers.length === 0) {
        return [];
    }

    const erpOrders = await fetchSalesOrders(orderNumbers);

    const orderMap = new Map(
        erpOrders.map(order => [
            String(order.orderId).trim(),
            order
        ])
    );

    const errors = [];

    for (const row of rows) {

        const order = orderMap.get(
            String(row.orderId ?? "").trim()
        );

        if (!order) {

            errors.push({
                excelRow: row.excelRow,
                fieldName: "orderId",
                errorCode: "ORDER_NOT_FOUND",
                message: "Sales order does not exist"
            });

            continue;
        }

        const itemExists = (order.items || []).some(item =>
            normalizeItem(item.item) === normalizeItem(row.item)
        );

        if (!itemExists) {

            errors.push({
                excelRow: row.excelRow,
                fieldName: "item",
                errorCode: "ITEM_NOT_FOUND",
                message: "Sales order item does not exist"
            });
        }

        if (
            row.customerCode &&
            String(order.customerCode ?? "").trim() !==
            String(row.customerCode).trim()
        ) {

            errors.push({
                excelRow: row.excelRow,
                fieldName: "customerCode",
                errorCode: "CUSTOMER_MISMATCH",
                message: "Customer does not match sales order"
            });
        }
    }

    return errors;
}

module.exports = {
    validateERPOrders
};