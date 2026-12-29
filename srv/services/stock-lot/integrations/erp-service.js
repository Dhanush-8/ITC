const { SELECT } = require("@sap/cds/lib/ql/cds-ql");
const { connectToErp } = require("./erp-connection");
const STRING = require("../../../utils/constants/stocklot-strings");
const { getLogger } = require("../../../lib/logging/logger");

const MAX_CONCURRENT_LOOKUPS = 8;
const stockLotLogger = getLogger(STRING.LOG_MODULES.STOCK_LOT);

async function mapWithConcurrency(values, concurrency, callback) {
  const results = new Array(values.length);
  let nextIndex = 0;

  const workers = Array.from(
    { length: Math.min(concurrency, values.length) },
    async () => {
      while (nextIndex < values.length) {
        const index = nextIndex++;
        results[index] = await callback(values[index]);
      }
    },
  );

  await Promise.all(workers);
  return results.flat();
}

function getExpandedItems(value) {
  if (Array.isArray(value)) {
    return value;
  }
  return Array.isArray(value?.results) ? value.results : [];
}

function getSalesOrderResults(value) {
  if (Array.isArray(value)) {
    return value;
  }

  const response = value?.d ?? value;
  if (Array.isArray(response?.results)) {
    return response.results;
  }

  return response ? [response] : [];
}

async function fetchSalesOrders(orderNumbers, req) {
  const uniqueOrderNumbers = [
    ...new Set(orderNumbers.map((orderNumber) => String(orderNumber).trim())),
  ].filter(Boolean);
  if (uniqueOrderNumbers.length === 0) {
    return [];
  }

  try {
    const erp = await connectToErp(req);
    const { Sal_Ord_HeaderSet } = erp.entities;
    const orders = await mapWithConcurrency(
      uniqueOrderNumbers,
      MAX_CONCURRENT_LOOKUPS,
      async (orderNumber) => {
        const headers = await erp.run(
          SELECT.from(Sal_Ord_HeaderSet)
            .columns(
              "Sales_Doc",
              "Customer_Id",
              { ref: ["HDRTOITMNAV"], expand: ["*"] },
            )
            .where({ Sales_Doc: orderNumber }),
        );

        return getSalesOrderResults(headers).map((header) => ({
          orderId: header.Sales_Doc,
          customerCode: header.Customer_Id,
          items: getExpandedItems(header.HDRTOITMNAV).map((item) => ({
            item: item.Item_No,
          })),
        }));
      },
    );

    stockLotLogger.info(STRING.LOG_MESSAGES.ERP_ORDER_LOOKUP_COMPLETED, {
      event: STRING.LOG_EVENTS.ERP_ORDER_LOOKUP_COMPLETED,
      outcome: STRING.LOG_OUTCOMES.SUCCESS,
      requestedOrderCount: uniqueOrderNumbers.length,
      returnedOrderCount: orders.length,
    });
    return orders;
  } catch (error) {
    stockLotLogger.error(STRING.LOG_MESSAGES.ERP_ORDER_LOOKUP_FAILED, {
      event: STRING.LOG_EVENTS.ERP_ORDER_LOOKUP_FAILED,
      outcome: STRING.LOG_OUTCOMES.FAILURE,
      requestedOrderCount: uniqueOrderNumbers.length,
      errorName: error?.name ?? typeof error,
      errorCode: error?.code ?? null,
    });
    throw error;
  }
}

module.exports = {
  fetchSalesOrders,
};
