const cds = require("@sap/cds");
const ExcelJS = require("exceljs");

module.exports = cds.service.impl(async function () {

    const { salesLot, stockLotItem } = cds.entities;

    this.on("downloadExcel", async (req) => {

        // Read actual Sales Lots from the database
        const lots = await SELECT.from(salesLot).columns(
            "*",
            {
                ref: ["stockType"],
                expand: ["*"]
            }
        );

        // Read actual Stock Lot Items
        const items = await SELECT.from(stockLotItem);

        // Create workbook
        const workbook = new ExcelJS.Workbook();

        const worksheet = workbook.addWorksheet("Stock Lots");

        // Excel columns
        worksheet.columns = [
            { header: "Reference No", key: "referenceNo", width: 18 },
            { header: "Plant", key: "plant", width: 15 },
            { header: "Stock Type", key: "stockType", width: 15 },
            { header: "Start Date", key: "startDate", width: 20 },
            { header: "Validity", key: "validity", width: 20 },
            { header: "Sales Office", key: "salesOffice", width: 15 },
            { header: "STO No", key: "stoNo", width: 18 },
            { header: "Rejection Reason", key: "rejReason", width: 20 },

            { header: "Item", key: "item", width: 10 },
            { header: "Order ID", key: "orderId", width: 15 },
            { header: "Material No", key: "matNo", width: 15 },
            { header: "Description", key: "description", width: 25 },
            { header: "Product Code", key: "prodCode", width: 15 },
            { header: "Type Code", key: "typeCode", width: 15 },
            { header: "Paper Machine", key: "paperMachine", width: 18 },
            { header: "SLoc", key: "sloc", width: 12 },
            { header: "Packing", key: "packing", width: 15 },
            { header: "GSM", key: "gsm", width: 10 },
            { header: "Width", key: "width", width: 10 },
            { header: "Length", key: "length", width: 10 },
            { header: "Roll OD", key: "rollOd", width: 10 },
            { header: "Core Type", key: "coreType", width: 15 },
            { header: "Rolls Per ID", key: "rollsPerId", width: 12 },
            { header: "Age", key: "age", width: 10 },
            { header: "No Of Batch", key: "noOfBatch", width: 12 },

            // Editable fields
            { header: "Available Quantity", key: "avalQty", width: 20 },
            { header: "Net Weight", key: "netWt", width: 15 },
            { header: "Gross Weight", key: "grossWt", width: 15 }
        ];

        // Header styling
        worksheet.getRow(1).font = {
            bold: true
        };

        worksheet.getRow(1).alignment = {
            vertical: "middle",
            horizontal: "center"
        };

        // Create Excel rows
        for (const lot of lots) {

            const lotItems = items.filter(
                item => item.lot_referenceNo === lot.referenceNo
            );

            for (const item of lotItems) {

                worksheet.addRow({
                    referenceNo: lot.referenceNo,

                    // Plant is currently optional in our test data
                    plant: lot.plant_ID || "",

                    // Stock Type
                    stockType: lot.stockType
                        ? lot.stockType.type
                        : "",

                    startDate: lot.startDate,
                    validity: lot.validity,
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

                    avalQty: item.avalQty,
                    netWt: item.netWt,
                    grossWt: item.grossWt
                });
            }
        }

        // Protect all cells first
        worksheet.eachRow((row) => {
            row.eachCell((cell) => {
                cell.protection = {
                    locked: true
                };
            });
        });

        // Unlock only editable columns
        const editableColumns = [
            "avalQty",
            "netWt",
            "grossWt"
        ];

        for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {

            for (const columnKey of editableColumns) {

                const column = worksheet.getColumn(columnKey);
                const cell = worksheet.getCell(rowNumber, column.number);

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
            }
        }

        // Protect worksheet
        await worksheet.protect("StockLotPOC", {
            selectLockedCells: true,
            selectUnlockedCells: true
        });

        // Generate XLSX buffer
        const buffer = await workbook.xlsx.writeBuffer();

        // Return Excel file
        req._.res.setHeader(
            "Content-Type",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        );

        req._.res.setHeader(
            "Content-Disposition",
            'attachment; filename="Stock_Lots.xlsx"'
        );

        req._.res.setHeader(
            "Content-Length",
            buffer.length
        );

        req._.res.end(buffer);
    });
});