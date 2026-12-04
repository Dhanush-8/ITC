const cds = require("@sap/cds");
const { randomUUID } = require("node:crypto");
const ExcelJS = require("exceljs");
const { validateAndReadExcel } = require("./lib/file-validator");

const { parseExcel } = require("./lib/excel-parser");

const { validateDuplicates } = require("./lib/duplicate-validator");

const { validateStockRows } = require("./lib/stock-validator");

const { validateERPOrders } = require("./lib/erp-validator");

const { generateLotNumber } = require("./lib/lot-number-generator");
module.exports = cds.service.impl(async function () {
  const { salesLot, stockLotItem } = cds.entities;

  const { UploadBatches, StockLots, StockLotUploadErrors } =
    cds.entities("itc.stockbidding");

  this.on("downloadExcel", async (req) => {
    // Read actual Sales Lots from the database
    const lots = await SELECT.from(salesLot).columns("*", {
      ref: ["stockType"],
      expand: ["*"],
    });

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
      { header: "Gross Weight", key: "grossWt", width: 15 },
    ];

    // Header styling
    worksheet.getRow(1).font = {
      bold: true,
    };

    worksheet.getRow(1).alignment = {
      vertical: "middle",
      horizontal: "center",
    };

    // Create Excel rows
    for (const lot of lots) {
      const lotItems = items.filter(
        (item) => item.lot_referenceNo === lot.referenceNo,
      );

      for (const item of lotItems) {
        worksheet.addRow({
          referenceNo: lot.referenceNo,

          // Plant is currently optional in our test data
          plant: lot.plant_ID || "",

          // Stock Type
          stockType: lot.stockType ? lot.stockType.type : "",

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
          grossWt: item.grossWt,
        });
      }
    }

    // Protect all cells first
    worksheet.eachRow((row) => {
      row.eachCell((cell) => {
        cell.protection = {
          locked: true,
        };
      });
    });

    // Unlock only editable columns
    const editableColumns = ["avalQty", "netWt", "grossWt"];

    for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
      for (const columnKey of editableColumns) {
        const column = worksheet.getColumn(columnKey);
        const cell = worksheet.getCell(rowNumber, column.number);

        cell.protection = {
          locked: false,
        };

        // Highlight editable cells
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: {
            argb: "FFF2CC",
          },
        };
      }
    }

    // Protect worksheet
    await worksheet.protect("StockLotPOC", {
      selectLockedCells: true,
      selectUnlockedCells: true,
    });

    // Generate XLSX buffer
    const buffer = await workbook.xlsx.writeBuffer();

    // Return Excel file
    req._.res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );

    req._.res.setHeader(
      "Content-Disposition",
      'attachment; filename="Stock_Lots.xlsx"',
    );

    req._.res.setHeader("Content-Length", buffer.length);

    req._.res.end(buffer);
  });

  this.on("uploadExcel", async (req) => {
    const {
      file,
      fileName,
      stockType,
      customerName,
      plant,
      startDateTime,
      validityEndDateTime,
    } = req.data;

    // --------------------------------------------------
    // 1. Validate and parse the uploaded Excel file
    // --------------------------------------------------
    if (!customerName || !customerName.trim()) {
      return req.reject(400, "Customer Name is mandatory");
    }
    let rows;

    try {
      const workbook = validateAndReadExcel(file);

      rows = parseExcel(workbook);
      if (plant) {
        rows.forEach((row) => {
          row.plant = plant;
        });
      }

      if (!rows.length) {
        return req.reject(400, "Excel file contains no data rows");
      }
    } catch (error) {
      return req.reject(400, error.message);
    }

    // --------------------------------------------------
    // 2. Create upload batch and perform validations
    // --------------------------------------------------

    const batchID = randomUUID();

    const uploadedBy = req.user?.id || "UNKNOWN";

    return cds.tx(async (tx) => {
      const batch = {
        ID: batchID,
        fileName: fileName || "stock-lot-upload.xlsx",
        uploadedBy,
        uploadedAt: new Date(),
        status: "PROCESSING",
        totalRows: rows.length,
        acceptedRows: 0,
        rejectedRows: 0,
      };

      await tx.run(INSERT.into(UploadBatches).entries(batch));

      let errors = [];

      // --------------------------------------------------
      // 3. Duplicate validation
      // --------------------------------------------------

      const duplicateErrors = validateDuplicates(rows);

      if (duplicateErrors.length > 0) {
        errors.push(...duplicateErrors);

        // Required exact business error message
        return await saveFailedBatch(
          tx,
          batchID,
          rows.length,
          errors,
          "Duplicate records exist in the file please remove and upload",
        );
      }

      // --------------------------------------------------
      // 4. Stock type and mandatory field validation
      // --------------------------------------------------

      const stockErrors = validateStockRows(rows, stockType);

      errors.push(...stockErrors);

      // --------------------------------------------------
      // 5. ERP sales order validation
      // --------------------------------------------------

    //   if (errors.length === 0) {
    //     try {
    //       const erpErrors = await validateERPOrders(rows);

    //       errors.push(...erpErrors);
    //     } catch (error) {
    //       errors.push({
    //         excelRow: 0,
    //         fieldName: "ERP",
    //         errorCode: "ERP_INTEGRATION_ERROR",
    //         message: error.message,
    //       });
    //     }
    //   }

      // --------------------------------------------------
      // 6. Stop if any validation errors exist
      // --------------------------------------------------

      if (errors.length > 0) {
        return await saveFailedBatch(
          tx,
          batchID,
          rows.length,
          errors,
          "Stock lot upload validation failed",
        );
      }

      // --------------------------------------------------
      // 7. Generate lot numbers
      // --------------------------------------------------

      const stockLotEntries = [];

      try {
        for (const row of rows) {
          const lotNumber = await generateLotNumber(tx, row);

          stockLotEntries.push({
            ID: randomUUID(),

            lotNumber,

            uploadBatch_ID: batchID,

            machine: row.machine,

            sloc: row.sloc,

            // Your CDS currently has a typo: categoty
            categoty: row.category,

            orderId: row.orderId,

            item: row.item,

            materialNo: row.materialNo,

            type_code: row.type_code,

            packing: row.packing,

            gsm: row.gsm,

            width: row.width,

            length: row.length,

            roll_od: row.roll_od,

            coreType: row.coreType,

            rollsPerPack: row.rollsPerPack,

            net_wt: row.net_wt,

            age: row.age,

            prod_code: row.prod_code,

            sales_office: row.sales_office,

            stockType: row.stockType,
            customerName: customerName.trim(),

            stockClass: row.stockClass,

            aval_qty: row.aval_qty,

            grood_wt: row.grood_wt,

            sto_no: row.sto_no,

            customerCode: row.customerCode,

            customerName: row.customerName,

            plant: row.plant,
            startDateTime,
            validityEndDateTime,

            status: "UPLOADED",
          });
        }
      } catch (error) {
        errors.push({
          excelRow: 0,
          fieldName: "lotNumber",
          errorCode: "LOT_NUMBER_GENERATION_ERROR",
          message: error.message,
        });

        return await saveFailedBatch(
          tx,
          batchID,
          rows.length,
          errors,
          "Unable to generate stock lot numbers",
        );
      }

      // --------------------------------------------------
      // 8. Save all stock lots
      // --------------------------------------------------

      await tx.run(INSERT.into(StockLots).entries(stockLotEntries));

      // --------------------------------------------------
      // 9. Update batch as successful
      // --------------------------------------------------

      await tx.run(
        UPDATE(UploadBatches)
          .set({
            status: "COMPLETED",
            acceptedRows: stockLotEntries.length,
            rejectedRows: 0,
            errorMessage: null,
          })
          .where({ ID: batchID }),
      );

      // --------------------------------------------------
      // 10. Return success response
      // --------------------------------------------------

      return {
        uploadBatchID: batchID,
        status: "COMPLETED",
        totalRows: rows.length,
        acceptedRows: stockLotEntries.length,
        rejectedRows: 0,
        message: "Stock lots uploaded successfully",
      };
    });

    // --------------------------------------------------
    // Helper: Save validation failures
    // --------------------------------------------------

    async function saveFailedBatch(tx, batchID, totalRows, errors, message) {
      const errorEntries = errors.map((error) => ({
        ID: randomUUID(),

        uploadBatch_ID: batchID,

        excelRow: error.excelRow || 0,

        fieldName: error.fieldName || null,

        errorCode: error.errorCode || "VALIDATION_ERROR",

        message: error.message,

        sourceValue:
          error.sourceValue == null
            ? null
            : String(error.sourceValue).substring(0, 255),
      }));

      if (errorEntries.length > 0) {
        await tx.run(INSERT.into(StockLotUploadErrors).entries(errorEntries));
      }

      const rejectedRows = new Set(
        errors
          .map((error) => error.excelRow)
          .filter((rowNumber) => rowNumber > 0),
      ).size;

      await tx.run(
        UPDATE(UploadBatches)
          .set({
            status: "VALIDATION_FAILED",
            acceptedRows: 0,
            rejectedRows,
            errorMessage: message,
          })
          .where({ ID: batchID }),
      );

      return {
        uploadBatchID: batchID,
        status: "VALIDATION_FAILED",
        totalRows,
        acceptedRows: 0,
        rejectedRows,
        message,
      };
    }
  });
});
