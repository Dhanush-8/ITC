const cds = require("@sap/cds");
const ExcelJS = require("exceljs");

let routesRegistered = false;

/**
 * Mock data for the Excel POC.
 */
const MOCK_STOCK_LOTS = [
    {
        referenceNo: "SL100001",
        plant: "1001",
        stockType: "FINISHED",
        startDate: "2026-11-01T00:00:00",
        validity: "2026-12-31T23:59:59",
        salesOffice: "HYD",
        stoNo: "STO100001",
        rejReason: "",
        items: [
            {
                item: "000010",
                orderId: "4500000010",
                matNo: "MAT10001",
                description: "Premium Copier Paper",
                prodCode: "CP01",
                typeCode: "A4",
                paperMachine: "PM01",
                sloc: "1001",
                packing: "BOX",
                gsm: "80",
                width: "210",
                length: "297",
                rollOd: "500",
                coreType: "CORE-76",
                rollsPerId: "10",
                age: 5,
                noOfBatch: 2,
                avalQty: 125.500,
                netWt: 120.250,
                grossWt: 125.750
            },
            {
                item: "000020",
                orderId: "4500000011",
                matNo: "MAT10002",
                description: "Premium Printing Paper",
                prodCode: "PP01",
                typeCode: "A3",
                paperMachine: "PM02",
                sloc: "1001",
                packing: "ROLL",
                gsm: "90",
                width: "297",
                length: "420",
                rollOd: "600",
                coreType: "CORE-76",
                rollsPerId: "8",
                age: 8,
                noOfBatch: 1,
                avalQty: 200.000,
                netWt: 195.500,
                grossWt: 202.000
            }
        ]
    },
    {
        referenceNo: "SL100002",
        plant: "1002",
        stockType: "BLOCKED",
        startDate: "2026-11-10T00:00:00",
        validity: "2026-12-15T23:59:59",
        salesOffice: "BLR",
        stoNo: "STO100002",
        rejReason: "Quality Inspection",
        items: [
            {
                item: "000010",
                orderId: "4500000020",
                matNo: "MAT20001",
                description: "Industrial Kraft Paper",
                prodCode: "KP01",
                typeCode: "KRAFT",
                paperMachine: "PM03",
                sloc: "2001",
                packing: "ROLL",
                gsm: "120",
                width: "500",
                length: "700",
                rollOd: "700",
                coreType: "CORE-76",
                rollsPerId: "6",
                age: 12,
                noOfBatch: 3,
                avalQty: 300.750,
                netWt: 290.500,
                grossWt: 305.000
            }
        ]
    }
];

/**
 * Columns that the user is allowed to edit.
 */
const EDITABLE_COLUMNS = [
    "Available Quantity (Editable)",
    "Net Weight (Editable)",
    "Gross Weight (Editable)"
];


/**
 * Creates the Excel workbook.
 */
async function buildStockLotWorkbook() {

    const workbook = new ExcelJS.Workbook();

    workbook.creator = "SAP CAP";
    workbook.created = new Date();

    const worksheet = workbook.addWorksheet("Stock Lots");

    /**
     * Define Excel columns.
     */
    worksheet.columns = [
        { header: "Reference No", key: "referenceNo", width: 20 },
        { header: "Plant", key: "plant", width: 15 },
        { header: "Stock Type", key: "stockType", width: 20 },
        { header: "Start Date", key: "startDate", width: 22 },
        { header: "Validity", key: "validity", width: 22 },
        { header: "Sales Office", key: "salesOffice", width: 18 },
        { header: "STO No", key: "stoNo", width: 20 },
        { header: "Rejection Reason", key: "rejReason", width: 25 },

        { header: "Item", key: "item", width: 12 },
        { header: "Order ID", key: "orderId", width: 20 },
        { header: "Material No", key: "matNo", width: 20 },
        { header: "Description", key: "description", width: 30 },
        { header: "Product Code", key: "prodCode", width: 18 },
        { header: "Type Code", key: "typeCode", width: 15 },
        { header: "Paper Machine", key: "paperMachine", width: 18 },
        { header: "SLoc", key: "sloc", width: 15 },
        { header: "Packing", key: "packing", width: 18 },
        { header: "GSM", key: "gsm", width: 12 },
        { header: "Width", key: "width", width: 12 },
        { header: "Length", key: "length", width: 12 },
        { header: "Roll OD", key: "rollOd", width: 12 },
        { header: "Core Type", key: "coreType", width: 15 },
        { header: "Rolls Per ID", key: "rollsPerId", width: 15 },
        { header: "Age", key: "age", width: 10 },
        { header: "No Of Batch", key: "noOfBatch", width: 15 },

        // Editable columns
        {
            header: "Available Quantity (Editable)",
            key: "avalQty",
            width: 25
        },
        {
            header: "Net Weight (Editable)",
            key: "netWt",
            width: 22
        },
        {
            header: "Gross Weight (Editable)",
            key: "grossWt",
            width: 22
        }
    ];


    /**
     * Header formatting.
     */
    const headerRow = worksheet.getRow(1);

    headerRow.font = {
        bold: true
    };

    headerRow.alignment = {
        vertical: "middle",
        horizontal: "center"
    };


    /**
     * Freeze the header row.
     */
    worksheet.views = [
        {
            state: "frozen",
            ySplit: 1
        }
    ];


    /**
     * Add mock data.
     *
     * One Excel row is created for each stock lot item.
     */
    for (const lot of MOCK_STOCK_LOTS) {

        for (const item of lot.items) {

            worksheet.addRow({

                referenceNo: lot.referenceNo,
                plant: lot.plant,
                stockType: lot.stockType,

                startDate: lot.startDate
                    ? new Date(lot.startDate)
                    : null,

                validity: lot.validity
                    ? new Date(lot.validity)
                    : null,

                salesOffice: lot.salesOffice,
                stoNo: lot.stoNo,
                rejReason: lot.rejReason,

                item: item.item,
                orderId: item.orderId,
                matNo: item.matNo,
                description: item.description,
                prodCode: item.prodCode,
                typeCode: item.typeCode,
                paperMachine: item.paperMachine,
                sloc: item.sloc,
                packing: item.packing,
                gsm: item.gsm,
                width: item.width,
                length: item.length,
                rollOd: item.rollOd,
                coreType: item.coreType,
                rollsPerId: item.rollsPerId,
                age: item.age,
                noOfBatch: item.noOfBatch,

                // Editable values
                avalQty: item.avalQty,
                netWt: item.netWt,
                grossWt: item.grossWt
            });
        }
    }


    /**
     * Number formatting.
     */
    worksheet.getColumn("startDate").numFmt =
        "yyyy-mm-dd hh:mm:ss";

    worksheet.getColumn("validity").numFmt =
        "yyyy-mm-dd hh:mm:ss";

    worksheet.getColumn("avalQty").numFmt =
        "0.000";

    worksheet.getColumn("netWt").numFmt =
        "0.000";

    worksheet.getColumn("grossWt").numFmt =
        "0.000";


    /**
     * Lock every cell by default.
     */
    worksheet.eachRow((row) => {

        row.eachCell((cell) => {

            cell.protection = {
                locked: true
            };

        });

    });


    /**
     * Editable columns.
     */
    const editableColumns = [
        "avalQty",
        "netWt",
        "grossWt"
    ];


    /**
     * Unlock and highlight editable cells.
     */
    for (const columnKey of editableColumns) {

        const column = worksheet.getColumn(columnKey);

        column.eachCell((cell) => {

            // Allow editing
            cell.protection = {
                locked: false
            };

            // Highlight editable cells
            cell.fill = {
                type: "pattern",
                pattern: "solid",
                fgColor: {
                    argb: "FFF2CC"
                }
            };

        });

    }


    /**
     * Protect the worksheet.
     *
     * All locked cells are now read-only.
     * Only cells with locked:false can be edited.
     */
    await worksheet.protect("StockLotPOC", {

        selectLockedCells: true,
        selectUnlockedCells: true

    });


    /**
     * Generate the Excel file as a Buffer.
     */
    return await workbook.xlsx.writeBuffer();
}

/**
 * Read the XLSX upload.
 */
async function processUploadedWorkbook(buffer) {

    const workbook = new ExcelJS.Workbook();

    await workbook.xlsx.load(buffer);

    const worksheet = workbook.getWorksheet("Stock Lots");

    if (!worksheet) {
        throw new Error(
            'Worksheet "Stock Lots" was not found.'
        );
    }

    /**
     * Read headers.
     */
    const headers = {};

    worksheet.getRow(1).eachCell((cell, columnNumber) => {

        headers[cell.value] = columnNumber;

    });

    /**
     * Required columns.
     *
     * Reference No + Item identify the row.
     */
    const requiredHeaders = [
        "Reference No",
        "Item",
        "Available Quantity (Editable)",
        "Net Weight (Editable)",
        "Gross Weight (Editable)"
    ];

    for (const header of requiredHeaders) {

        if (!headers[header]) {

            throw new Error(
                `Required column "${header}" is missing from the Excel file.`
            );

        }
    }

    let updatedRows = 0;

    const errors = [];

    /**
     * Process every Excel data row.
     */
    for (
        let rowNumber = 2;
        rowNumber <= worksheet.rowCount;
        rowNumber++
    ) {

        const row = worksheet.getRow(rowNumber);

        /**
         * Skip completely empty rows.
         */
        if (
            row.values.length === 0 ||
            row.values.every(
                (value) =>
                    value === null ||
                    value === undefined ||
                    value === ""
            )
        ) {
            continue;
        }

        const referenceNo =
            row.getCell(headers["Reference No"]).value;

        const itemNumber =
            row.getCell(headers["Item"]).value;

        const avalQty =
            row.getCell(
                headers["Available Quantity (Editable)"]
            ).value;

        const netWt =
            row.getCell(
                headers["Net Weight (Editable)"]
            ).value;

        const grossWt =
            row.getCell(
                headers["Gross Weight (Editable)"]
            ).value;

        /**
         * Validate row identity.
         */
        if (!referenceNo || !itemNumber) {

            errors.push({
                row: rowNumber,
                message:
                    "Reference No and Item are required."
            });

            continue;
        }

        /**
         * Find the lot.
         */
        const lot = MOCK_STOCK_LOTS.find(
            (lot) =>
                String(lot.referenceNo) ===
                String(referenceNo)
        );

        if (!lot) {

            errors.push({
                row: rowNumber,
                message:
                    `Stock Lot "${referenceNo}" was not found.`
            });

            continue;
        }

        /**
         * Find the item.
         */
        const item = lot.items.find(
            (item) =>
                String(item.item) ===
                String(itemNumber)
        );

        if (!item) {

            errors.push({
                row: rowNumber,
                message:
                    `Item "${itemNumber}" was not found for Stock Lot "${referenceNo}".`
            });

            continue;
        }

        /**
         * Update only the editable fields.
         */
        if (
            avalQty !== null &&
            avalQty !== undefined &&
            avalQty !== ""
        ) {
            item.avalQty = Number(avalQty);
        }

        if (
            netWt !== null &&
            netWt !== undefined &&
            netWt !== ""
        ) {
            item.netWt = Number(netWt);
        }

        if (
            grossWt !== null &&
            grossWt !== undefined &&
            grossWt !== ""
        ) {
            item.grossWt = Number(grossWt);
        }

        updatedRows++;
    }

    return {
        success: errors.length === 0,
        updatedRows,
        errors
    };
}


/**
 * Read the raw request body into a Buffer.
 *
 * The upload endpoint accepts the XLSX directly:
 *
 * Content-Type:
 * application/vnd.openxmlformats-officedocument.spreadsheetml.sheet
 */
function readRequestBody(req) {

    return new Promise((resolve, reject) => {

        const chunks = [];

        req.on("data", (chunk) => {
            chunks.push(chunk);
        });

        req.on("end", () => {

            resolve(
                Buffer.concat(chunks)
            );

        });

        req.on("error", reject);
    });
}


/**
 * CAP service implementation.
 */
module.exports = cds.service.impl(function () {

    /**
     * OData action placeholder.
     *
     * Actual binary download is handled through
     * the raw HTTP endpoint.
     */
    this.on("downloadExcel", async () => {
        return;
    });


    /**
     * Register raw HTTP routes.
     */
    cds.on("served", () => {

        if (routesRegistered) {
            return;
        }

        routesRegistered = true;


        /**
         * DOWNLOAD EXCEL
         *
         * POST /stock-lot/downloadExcel
         */
        cds.app.post(
            "/stock-lot/downloadExcel",
            async (req, res) => {

                try {

                    const buffer =
                        await buildStockLotWorkbook();

                    res.status(200);

                    res.setHeader(
                        "Content-Type",
                        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    );

                    res.setHeader(
                        "Content-Disposition",
                        'attachment; filename="Stock_Lots.xlsx"'
                    );

                    res.setHeader(
                        "Content-Length",
                        buffer.length
                    );

                    res.end(buffer);

                } catch (error) {

                    console.error(
                        "Stock Lot Excel generation failed:",
                        error
                    );

                    if (!res.headersSent) {

                        res.status(500).json({
                            error:
                                "Failed to generate Stock Lot Excel file",

                            message:
                                error.message
                        });

                    } else {

                        res.end();
                    }
                }
            }
        );


        /**
         * UPLOAD EXCEL
         *
         * POST /stock-lot/uploadExcel
         */
        cds.app.post(
            "/stock-lot/uploadExcel",
            async (req, res) => {

                try {

                    console.log(
                        "Stock Lot Excel upload started..."
                    );

                    const buffer =
                        await readRequestBody(req);

                    if (!buffer || buffer.length === 0) {

                        return res.status(400).json({
                            success: false,
                            message:
                                "No Excel file was received."
                        });
                    }

                    const result =
                        await processUploadedWorkbook(buffer);

                    console.log(
                        "Stock Lot Excel upload completed:",
                        result
                    );

                    return res.status(200).json({
                        success: result.success,
                        message:
                            `Excel processed successfully. ${result.updatedRows} row(s) updated.`,
                        updatedRows:
                            result.updatedRows,
                        errors:
                            result.errors
                    });

                } catch (error) {

                    console.error(
                        "Stock Lot Excel upload failed:",
                        error
                    );

                    return res.status(500).json({
                        success: false,
                        message:
                            "Failed to process Stock Lot Excel file.",
                        error:
                            error.message
                    });
                }
            }
        );
    });
});