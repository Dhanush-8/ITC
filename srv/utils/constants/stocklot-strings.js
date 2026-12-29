"use strict";

module.exports = Object.freeze({
  EVENTS: Object.freeze({
    UPLOAD_STOCK_LOT: "uploadStockLot",
    PREVIEW_STOCK_LOT_UPLOAD: "previewStockLotUpload",
    GET_STOCK_DASHBOARD: "getstocklotdashboard",
    EXPORT_STOCK_LOT_BID: "exportstocklotbid",
    DOWNLOAD_STOCK_LOTS: "downloadStockLots",
    IMPORT_STOCK_LOT_BID: "importstocklotbid",
    SUBMIT_BID: "submitBid",
    APPROVE_BID: "approveBid",
    GET_AUCTION_BIDS: "getReviewerAuctionBids",
    GET_SLOT_AUCTION: "getSlotAuction",
    GET_STOCK_LOT_FOR_DEALER: "getStockLotForDealer",
    GET_OPEN_AUCTION_REFERENCE: "getOpenAuctionReferences",
    GET_OPEN_AUCTION_REFERENCES_FOR_DEALER:
      "getOpenAuctionReferencesForDealer",
  }),

  LOG_MODULES: Object.freeze({
    STOCK_LOT: "StockLot",
  }),

  LOG_EVENTS: Object.freeze({
    REQUEST_REJECTED: "STOCK_LOT_REQUEST_REJECTED",
    REQUEST_FAILED: "STOCK_LOT_REQUEST_FAILED",
    REQUEST_COMPLETED: "STOCK_LOT_REQUEST_COMPLETED",
    DEALER_CUSTOMER_RESOLVED: "STOCK_LOT_DEALER_CUSTOMER_RESOLVED",
    ERP_ORDER_LOOKUP_COMPLETED: "STOCK_LOT_ERP_ORDER_LOOKUP_COMPLETED",
    ERP_ORDER_LOOKUP_FAILED: "STOCK_LOT_ERP_ORDER_LOOKUP_FAILED",
    SAP_PRICE_SIMULATION_COMPLETED:
      "STOCK_LOT_SAP_PRICE_SIMULATION_COMPLETED",
    SAP_PRICE_SIMULATION_FAILED: "STOCK_LOT_SAP_PRICE_SIMULATION_FAILED",
    SAP_PRICE_SIMULATION_SKIPPED: "STOCK_LOT_SAP_PRICE_SIMULATION_SKIPPED",
    UPLOAD_VALIDATION_FAILED: "STOCK_LOT_UPLOAD_VALIDATION_FAILED",
    UPLOAD_COMPLETED: "STOCK_LOT_UPLOAD_COMPLETED",
    BID_SUBMISSION_COMPLETED: "STOCK_LOT_BID_SUBMISSION_COMPLETED",
    BID_APPROVAL_COMPLETED: "STOCK_LOT_BID_APPROVAL_COMPLETED",
    BID_APPROVAL_EMAIL_FAILED: "STOCK_LOT_BID_APPROVAL_EMAIL_FAILED",
    BID_WORKBOOK_EXPORTED: "STOCK_LOT_BID_WORKBOOK_EXPORTED",
    STOCK_LOTS_DOWNLOADED: "STOCK_LOTS_DOWNLOADED",
  }),

  LOG_MESSAGES: Object.freeze({
    REQUEST_REJECTED: "Stock lot request rejected",
    REQUEST_FAILED: "Stock lot request failed",
    REQUEST_COMPLETED: "Stock lot request completed",
    DEALER_CUSTOMER_RESOLVED: "Stock lot dealer customer resolved",
    ERP_ORDER_LOOKUP_COMPLETED: "Stock lot ERP order lookup completed",
    ERP_ORDER_LOOKUP_FAILED: "Stock lot ERP order lookup failed",
    SAP_PRICE_SIMULATION_COMPLETED:
      "Stock lot SAP price simulation completed",
    SAP_PRICE_SIMULATION_FAILED: "Stock lot SAP price simulation failed",
    SAP_PRICE_SIMULATION_SKIPPED: "Stock lot SAP price simulation skipped",
    UPLOAD_VALIDATION_FAILED: "Stock lot upload validation failed",
    UPLOAD_COMPLETED: "Stock lot upload completed",
    BID_SUBMISSION_COMPLETED: "Stock lot bid submission completed",
    BID_APPROVAL_COMPLETED: "Stock lot bid approval completed",
    BID_APPROVAL_EMAIL_FAILED: "Stock lot bid approval email failed",
    BID_WORKBOOK_EXPORTED: "Stock lot bid workbook exported",
    STOCK_LOTS_DOWNLOADED: "Stock lots downloaded",
  }),

  LOG_OUTCOMES: Object.freeze({
    SUCCESS: "SUCCESS",
    FAILURE: "FAILURE",
    DENIED: "DENIED",
  }),

  LOG_REASONS: Object.freeze({
    VALIDATION_FAILED: "VALIDATION_FAILED",
    RESOURCE_NOT_FOUND: "RESOURCE_NOT_FOUND",
    NOT_INVITED: "NOT_INVITED",
    BID_PERIOD_CLOSED: "BID_PERIOD_CLOSED",
    AUCTION_NOT_OPEN: "AUCTION_NOT_OPEN",
    FILE_VALIDATION_FAILED: "FILE_VALIDATION_FAILED",
    UPLOAD_VALIDATION_FAILED: "UPLOAD_VALIDATION_FAILED",
    PROCESSING_FAILED: "PROCESSING_FAILED",
  }),

  ERRORS: Object.freeze({
    CUSTOMER_ID_REQUIRED: "Customer ID is required",
    REFERENCE_NUMBER_REQUIRED: "Reference number is required",
    REFERENCE_ID_REQUIRED: "Reference ID is required",
    REFERENCE_AND_CUSTOMER_REQUIRED:
      "Reference number and customer ID are required",
    TOKEN_EMAIL_REQUIRED: "Authenticated token does not contain an email",
    TOKEN_EMAIL_INVALID:
      "Authenticated token email must contain a username before @",
    DEALER_CUSTOMER_NOT_FOUND: "No dealer customer was found for this email",
    DEALER_CUSTOMER_AMBIGUOUS:
      "Multiple dealer customers were found for this email",
    S4_ERP_NOT_IMPLEMENTED:
      "The selected ERP is not supported yet; S/4 integration is not implemented",
    REFERENCE_CUSTOMER_AND_STOCK_LOT_REQUIRED:
      "Reference number, customer ID, and stock lot ID are required",
    AUCTION_NOT_FOUND: "Auction was not found",
    INVALID_AUCTION_STATUS:
      "Status must be one of UPLOADED, OPEN, or CLOSED",
    AUCTION_OR_INVITATION_NOT_FOUND:
      "Auction not found or customer is not invited",
    CUSTOMER_NOT_INVITED: "Customer was not invited to this auction",
    STOCK_LOT_NOT_FOUND: "Stock lot was not found in this auction",
    BID_STOCK_LOT_NOT_FOUND:
      "Stock lot {stockLotID} was not found in this auction",
    BID_NOT_FOUND: "Bid was not found for this customer and lot",
    AT_LEAST_ONE_BID_REQUIRED: "At least one lot bid is required",
    BID_STOCK_LOT_ID_REQUIRED: "Bid {index} must include a stock lot ID",
    DUPLICATE_BID_STOCK_LOT:
      "Stock lot {stockLotID} appears more than once in the bid list",
    BID_PRICE_MUST_BE_POSITIVE:
      "Bid {index} price must be greater than zero",
    STOCK_LOT_FLOOR_PRICE_MISSING:
      "Stock lot {stockLotID} has no floor price",
    STOCK_LOT_FLOOR_PRICE_INVALID:
      "Stock lot {stockLotID} has an invalid floor price",
    BID_PRICE_MUST_EXCEED_FLOOR:
      "Bid price for stock lot {stockLotID} must be greater than its floor price",
    BID_QUANTITY_MUST_BE_POSITIVE:
      "Bid {index} quantity must be greater than zero",
    BID_DELIVERY_ADDRESS_REQUIRED:
      "Bid {index} requires a delivery address",
    STOCK_LOT_QUANTITY_MISSING:
      "Stock lot {stockLotID} has no available quantity",
    STOCK_LOT_QUANTITY_INVALID:
      "Stock lot {stockLotID} has an invalid available quantity",
    BID_QUANTITY_EXCEEDS_AVAILABLE:
      "Bid quantity for stock lot {stockLotID} cannot exceed its available quantity",
    BID_ALREADY_SUBMITTED:
      "A bid has already been submitted for stock lot {stockLotID}",
    STOCK_LOT_ALREADY_APPROVED:
      "Stock lot {stockLotID} has already been approved",
    BIDDING_PERIOD_CLOSED: "The bidding period is closed",
    BIDDING_PERIOD_NOT_OPEN: "The auction is not open for bidding",
    VALID_BIDDING_TIMES_REQUIRED:
      "A valid bidding start and end time are required; the end must be after the start and in the future",
    UPLOAD_FILE_REQUIRED: "Please upload an Excel file",
    BID_UPLOAD_FILE_REQUIRED: "Please upload a bid Excel file",
    INVITED_DEALERS_JSON_REQUIRED: "Invited dealers must be a JSON array",
    EXCEL_FILE_EMPTY: "Excel file contains no data rows",
    DUPLICATE_STOCK_LOTS:
      "Duplicate records exist in the file please remove and upload",
    STOCK_LOT_UPLOAD_VALIDATION_FAILED: "Stock lot upload validation failed",
    STOCK_LOT_NUMBER_GENERATION_FAILED:
      "Unable to generate stock lot numbers",
    STOCK_LOT_PRICE_LOOKUP_FAILED:
      "Unable to retrieve floor prices from SAP",
    SAP_SIMULATION_PLANT_REQUIRED:
      "Plant is required for SAP stock simulation",
    SAP_SIMULATION_QUANTITY_REQUIRED:
      "Available Quantity is required for SAP stock simulation",
    FLOOR_PRICE_NOT_FOUND:
      "SAP did not return a ZFLP floor price for this stock lot",
    STOCK_LOTS_UPLOADED: "Stock lots uploaded successfully",
    STOCK_LOT_UPLOAD_READY_TO_SAVE:
      "Stock lot upload passed validation and is ready to save",
    NO_INVITED_DEALERS: "At least one invited dealer is required",
    INVITED_DEALER_REQUIRED:
      "Invited dealer {index} must include a customer ID and name",
    DUPLICATE_INVITED_DEALER:
      "Customer {customerId} was invited more than once",
    BID_WORKBOOK_NO_SHEETS: "Bid workbook does not contain any sheets",
    BID_WORKBOOK_NO_ROWS: "The bid workbook contains no rows",
    BID_WORKBOOK_MISSING_COLUMNS:
      "Bid workbook is missing required columns: {columns}",
    UPLOADED_FILE_EMPTY: "Uploaded file is empty",
    FILE_SIZE_EXCEEDED: "File size cannot exceed 10 MB",
    INVALID_EXCEL_FILE: "Invalid Excel file",
    EXCEL_NO_SHEETS: "Excel file does not contain any sheets",
    EXCEL_MISSING_COLUMNS: "Missing required Excel columns: {columns}",
    EXCEL_UNEXPECTED_COLUMNS:
      "Excel file contains unsupported columns: {columns}",
    ORDER_ID_REQUIRED: "order id is mandatory",
    ITEM_REQUIRED: "item is mandatory",
    AGE_REQUIRED: "AGE is mandatory",
    SLOC_REQUIRED: "SLOC is mandatory",
    MATERIAL_REQUIRED: "Material is mandatory",
    PAPER_MACHINE_NOT_FOUND: "Paper machine does not exist in the machine list",
    SUB_PACKING_NOT_FOUND: "Packing type does not exist in the packing list",
    FIELD_MUST_BE_NUMERIC: "{field} must be numeric",
    FIELD_MUST_BE_POSITIVE: "{field} must be greater than zero",
    FIELD_REQUIRED_FOR_MATERIAL:
      "{field} is mandatory for this material",
    DUPLICATE_STOCK_LOT:
      "Stock lot with the same Order ID, Item, Age, and SLOC already exists",
    SALES_ORDER_NOT_FOUND: "Sales order does not exist",
    CUSTOMER_MISMATCH: "Customer does not match sales order",
    SALES_ORDER_LOOKUP_FAILED: "Unable to validate sales orders with ECC",
    PLANT_AND_STOCK_CLASS_REQUIRED: "Plant and Stock Class are mandatory",
    STOCK_LOT_NUMBER_RANGE_UPDATE_FAILED:
      "Failed to update stock lot number range",
    INVALID_STOCK_TYPE: "Please select a valid stock type",
    BID_APPROVAL_EMAIL_RECIPIENT_REQUIRED:
      "Cannot send bid approval email without a recipient",
    BID_APPROVAL_EMAIL_QUOTE_INVALID:
      "Cannot send bid approval email with an invalid quote",
    BID_APPROVAL_EMAIL_TIME_INVALID:
      "Cannot send bid approval email with an invalid approval time",
    BID_APPROVAL_EMAIL_SENDER_REQUIRED:
      "The Microsoft Graph sender mailbox is not configured",
    REQUEST_VALIDATION_FAILED: "Request validation failed",
    REQUEST_FAILED: "Stock-lot request failed",
    FIELD_RECEIVED_EXPECTED: "{field} received {received}; expected {expected}",
    FIELD_REQUIRED: "{field} is required",
    FIELD_UNSUPPORTED_VALUE: "{field} has an unsupported value",
    FIELD_OUTSIDE_RANGE: "{field} is outside the allowed range",
    FIELD_INVALID_FORMAT: "{field} has an invalid format",
    FIELD_VALIDATION_FAILED: "{field} failed validation ({code})",
    TIMESTAMP_FORMAT_HINT:
      " in ISO 8601 format (for example 2026-12-09T00:00:00.000Z)",
  }),
});
