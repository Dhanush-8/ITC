async function generateLotNumber(tx, row) {

    const plant = row.plant;
    const stockClass = row.stockClass;
    const businessDate = new Date();

    /*
     * Reserve the next number atomically from
     * StockLotNumberRanges.
     *
     * Do not implement using:
     * SELECT MAX(lastNumber) + 1
     *
     * Use a database-specific atomic update,
     * lock or sequence mechanism.
     */

    const sequence = await reserveNextSequence(
        tx,
        plant,
        stockClass,
        businessDate
    );

    return formatLotNumber(
        plant,
        stockClass,
        sequence,
        businessDate
    );
}

function formatLotNumber(plant, stockClass, sequence, date) {

    // Illustrative format only.

    const plantPrefix = plant.substring(0, 1);

    const datePart = date.toISOString()
        .slice(0, 10)
        .replaceAll("-", "");

    return `${plantPrefix}${stockClass}${sequence}${datePart}`;
}

async function reserveNextSequence(
    tx,
    plant,
    stockClass,
    businessDate
) {
    throw new Error(
        "Implement atomic number allocation for the configured database"
    );
}

module.exports = {
    generateLotNumber
};