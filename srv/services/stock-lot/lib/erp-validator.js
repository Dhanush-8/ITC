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

const STRING = require("../../../utils/constants/stocklot-strings");

async function validateERPOrders(rows, req) {
  const orderNumbers = getUniqueOrders(rows);
  if (orderNumbers.length === 0) {
    return { errors: [], customerByOrder: new Map() };
  }

  const erpOrders = await fetchSalesOrders(orderNumbers, req);
  console.log("erpOrders",erpOrders);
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
        sourceValue: row.orderId,
      });
      continue;
    }

    // if (row.customerCode && customerByOrder.get(orderNumber) !== String(row.customerCode).trim()
    // ) {
    //   errors.push({
    //     excelRow: row.excelRow,
    //     fieldName: "customerCode",
    //     errorCode: "CUSTOMER_MISMATCH",
    //     message: STRING.ERRORS.CUSTOMER_MISMATCH,
    //     sourceValue: row.customerCode,
    //   });
    // }
  }

  return { errors, customerByOrder };
}

module.exports = {
  validateERPOrders,
};
