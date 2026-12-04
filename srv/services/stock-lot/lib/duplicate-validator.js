function normalize(value) {

    return String(value ?? "")
        .trim()
        .toUpperCase();
}

function validateDuplicates(rows) {

    const seen = new Map();

    const duplicates = [];

    for (const row of rows) {

        const keyParts = [
            row.orderId,
            row.item,
            row.age,
            row.sloc
        ].map(normalize);

        if (keyParts.some(value => !value)) {
            continue;
        }

        const key = JSON.stringify(keyParts);

        if (seen.has(key)) {

            duplicates.push({
                firstRow: seen.get(key),
                duplicateRow: row.excelRow,
                key: keyParts
            });

        } else {

            seen.set(key, row.excelRow);
        }
    }

    return duplicates;
}

module.exports = {
    validateDuplicates
};