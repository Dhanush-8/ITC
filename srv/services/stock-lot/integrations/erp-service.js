const { SELECT } = require("@sap/cds/lib/ql/cds-ql");
const { connectToErp } = require("./erp-connection");

const MAX_CONCURRENT_LOOKUPS = 8;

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
  console.log("uniqueOrderNumbers",uniqueOrderNumbers)
  if (uniqueOrderNumbers.length === 0) {
    return [];
  }

  const erp = await connectToErp(req);
  console.log("erp",erp)
  const { Sal_Ord_HeaderSet } = erp.entities;
  console.log("Sal_Ord_HeaderSet",Sal_Ord_HeaderSet);

  return mapWithConcurrency(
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
}

module.exports = {
  fetchSalesOrders,
};
