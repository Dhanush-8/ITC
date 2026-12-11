const XLSX = require("xlsx");
const STRING = require("../../../utils/constants/stocklot-strings");

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

function validateAndReadExcel(base64File) {
  if (!base64File) {
    throw new Error(STRING.ERRORS.UPLOAD_FILE_REQUIRED);
  }

  // Handle data URL format if the UI sends one
  const base64 = String(base64File).replace(/^data:.*?;base64,/, "");

  const buffer = Buffer.from(base64, "base64");

  if (!buffer.length) {
    throw new Error(STRING.ERRORS.UPLOADED_FILE_EMPTY);
  }

  if (buffer.length > MAX_FILE_SIZE) {
    throw new Error(STRING.ERRORS.FILE_SIZE_EXCEEDED);
  }

  let workbook;

  try {
    workbook = XLSX.read(buffer, {
      type: "buffer",
      cellDates: false,
    });
  } catch (error) {
    throw new Error(STRING.ERRORS.INVALID_EXCEL_FILE);
  }

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error(STRING.ERRORS.EXCEL_NO_SHEETS);
  }

  return workbook;
}

module.exports = {
  validateAndReadExcel,
};
