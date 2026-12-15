const { fetchSalesOrders } = require("../integrations/erp-service");

function getUniqueOrders(rows) {
  return [
    ...new Set(
      rows
        .map((row) => String(row.orderId ?? "").trim())
        .filter(Boolean),
    ),
  ];
}

function normalizeItem(value) {
  return String(value ?? "")
    .trim()
    .replace(/^0+(?=\d)/, "");
}

const STRING = require("../../../utils/constants/stocklot-strings");

async function validateERPOrders(rows) {
  const orderNumbers = getUniqueOrders(rows);
  if (orderNumbers.length === 0) {
    return { errors: [], customerByOrder: new Map() };
  }

  const erpOrders = await fetchSalesOrders(orderNumbers);
  const ordersByNumber = new Map(
    erpOrders.map((order) => [String(order.orderId ?? "").trim(), order]),
  );
  const customerByOrder = new Map(
    erpOrders
      .filter((order) => order.customerCode != null)
      .map((order) => [
        String(order.orderId ?? "").trim(),
        String(order.customerCode).trim(),
      ]),
  );
  const errors = [];

  for (const row of rows) {
    const orderNumber = String(row.orderId ?? "").trim();
    const order = ordersByNumber.get(orderNumber);
    if (!order) {
      errors.push({
        excelRow: row.excelRow,
        fieldName: "orderId",
        errorCode: "ORDER_NOT_FOUND",
        message: STRING.ERRORS.SALES_ORDER_NOT_FOUND,
      });
      continue;
    }

    const itemExists = (order.items || []).some(
      (item) => normalizeItem(item.item) === normalizeItem(row.item),
    );
    if (!itemExists) {
      errors.push({
        excelRow: row.excelRow,
        fieldName: "item",
        errorCode: "ITEM_NOT_FOUND",
        message: STRING.ERRORS.SALES_ORDER_ITEM_NOT_FOUND,
      });
    }

    if (
      row.customerCode &&
      customerByOrder.get(orderNumber) !== String(row.customerCode).trim()
    ) {
      errors.push({
        excelRow: row.excelRow,
        fieldName: "customerCode",
        errorCode: "CUSTOMER_MISMATCH",
        message: STRING.ERRORS.CUSTOMER_MISMATCH,
      });
    }
  }

  return { errors, customerByOrder };
}

module.exports = {
  validateERPOrders,
};
