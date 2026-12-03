const XLSX = require("xlsx");

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

function validateAndReadExcel(base64File) {
  if (!base64File) {
    throw new Error("Please upload an Excel file");
  }

  // Handle data URL format if the UI sends one
  const base64 = String(base64File).replace(/^data:.*?;base64,/, "");

  const buffer = Buffer.from(base64, "base64");

  if (!buffer.length) {
    throw new Error("Uploaded file is empty");
  }

  if (buffer.length > MAX_FILE_SIZE) {
    throw new Error("File size cannot exceed 10 MB");
  }

  let workbook;

  try {
    workbook = XLSX.read(buffer, {
      type: "buffer",
      cellDates: false,
    });
  } catch (error) {
    throw new Error("Invalid Excel file");
  }

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error("Excel file does not contain any sheets");
  }

  return workbook;
}

module.exports = {
  validateAndReadExcel,
};
