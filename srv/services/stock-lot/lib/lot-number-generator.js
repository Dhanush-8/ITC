const cds = require("@sap/cds");
const STRING = require("../../../utils/constants/stocklot-strings");

const { SELECT, INSERT, UPDATE } = cds.ql;

const { StockLotNumberRanges } = cds.entities("itc.stockbidding");

async function generateLotNumber(tx, row) {
  const plant = String(row.plant || "").trim();
  const stockClass = String(row.stockClass || "").trim();

  if (!plant || !stockClass) {
    throw new Error(STRING.ERRORS.PLANT_AND_STOCK_CLASS_REQUIRED);
  }

  // CDS Date must use YYYY-MM-DD
  const businessDate = new Date().toISOString().slice(0, 10);

  const sequence = await reserveNextSequence(
    tx,
    plant,
    stockClass,
    businessDate,
  );

  return formatLotNumber(plant, stockClass, sequence, businessDate);
}

function formatLotNumber(plant, stockClass, sequence, businessDate) {
  const plantPrefix = plant.substring(0, 1);

  const sequencePart = String(sequence).padStart(6, "0");

  const datePart = businessDate.replaceAll("-", "");

  // Illustrative format only
  return `${plantPrefix}${stockClass}${sequencePart}${datePart}`;
}

async function reserveNextSequence(tx, plant, stockClass, businessDate) {
  const key = {
    plant,
    stockClass,
    businessDate,
  };

  // 1. Find and lock existing range
  let range = await tx.run(
    SELECT.one.from(StockLotNumberRanges).where(key).forUpdate(),
  );

  // 2. Initialize the range if this is the first allocation
  if (!range) {
    await tx.run(
      INSERT.into(StockLotNumberRanges).entries({
        ...key,
        lastNumber: 0,
      }),
    );

    // Newly initialized range starts at zero.
    range = { lastNumber: 0 };
  }

  // 3. Increment the number
  const nextNumber = Number(range.lastNumber) + 1;

  const affectedRows = await tx.run(
    UPDATE(StockLotNumberRanges).set({ lastNumber: nextNumber }).where(key),
  );

  // 4. Check whether the update actually affected a record
  if (affectedRows === 0) {
    throw new Error(STRING.ERRORS.STOCK_LOT_NUMBER_RANGE_UPDATE_FAILED);
  }

  return nextNumber;
}

module.exports = {
  generateLotNumber,
};
