# Stock Lot Auction API and Current Gaps

This guide documents the current Stock Lot upload and dealer-bidding flow. The
service and database use the name **Stock Lot** (`StockLotService`); “stock-slot”
is treated here as a reference to that feature.

The final section records requested or apparent gaps. Those are documentation
findings, not implemented behavior: email notifications and live ERP/system-data
validation are not currently part of the working upload flow.

## Service and routes

| Item | Value |
| --- | --- |
| CAP service | `StockLotService` |
| OData V4 base URL | `/odata/v4/stock-lot` |
| Additional HTTP routes | `/stock-lot` |
| Upload file limit | 10 MiB |

OData functions and actions use the OData base URL. The custom HTTP routes are
used for multipart Excel upload/download and bid workbook upload/download.

## End-to-end flow

1. A user uploads an Excel file, selects a stock type, plant, bidding window,
   and one or more invited dealers.
2. The backend parses the workbook and checks for duplicate lots and
   stock-type-specific data errors.
3. If validation succeeds, the backend creates an upload batch, auction,
   invited-dealer records, and stock-lot records in one transaction. It assigns
   a reference number and a lot number to each row.
4. Invited dealers can list eligible auction references, retrieve auction lots,
   and submit one bid per stock lot directly or using the bid workbook.
5. A reviewer can retrieve bids and approve a bid for a lot.
6. Auction status is refreshed at startup and every 60 seconds based on the
   configured start and end timestamps.

There is no email step in this flow.

## Uploading stock lots

### Multipart HTTP upload

`POST /stock-lot/uploadStockLot` accepts multipart form data. The file must use the
field name `file`. Other form fields are:

| Field | Required | Meaning |
| --- | --- | --- |
| `stockType` | Yes for successful validation | Stock type selected for all uploaded rows |
| `invitedDealers` | Yes | JSON array of `{ "customerId": "...", "customerName": "...", "customerEmail": "..." }`; email is optional |
| `plant` | Needed for lot-number generation | Plant code; when supplied, it overrides the plant on every parsed row |
| `startDateTime` | Yes | Auction start timestamp |
| `validityEndDateTime` | Yes | Auction end timestamp, later than the start |

`invitedDealers` may be sent as a JSON string or as a parsed array. At least one
dealer is required. Each dealer must have a non-empty ID and name, and a
customer ID cannot be repeated in the same request. When provided,
`customerEmail` is trimmed and saved with the invited dealer.

The route converts the uploaded file to base64 and sends it to the CAP action.
The response is JSON. A missing file returns HTTP 400; malformed dealer JSON
also returns HTTP 400.

### Previewing before saving

Call `POST /stock-lot/previewStockLotUpload` with the same multipart fields to
validate the workbook before saving. A successful preview returns
`READY_TO_SAVE`, normalized invited dealers, and the proposed stock-lot rows.
Validation failures return `VALIDATION_FAILED` with row-level `errors`. Preview
does not create an upload batch, auction, invitations, stock lots, or reserve
lot numbers. Generated lot numbers and the auction reference are assigned only
when the client calls `/stock-lot/uploadStockLot`.

The upload action validates again when saving, so changes made after preview
cannot bypass validation.

### OData action upload

The same action is exposed at:

```http
POST /odata/v4/stock-lot/uploadStockLot
Content-Type: application/json
```

Its request fields correspond to the multipart fields, with `file` containing
base64-encoded Excel content:

```json
{
  "file": "<base64-encoded-xlsx>",
  "fileName": "stock-lots.xlsx",
  "stockType": "RB_ZOPN",
  "invitedDealers": [
    {
      "customerId": "CUSTOMER-001",
      "customerName": "Dealer One",
      "customerEmail": "dealer@example.com"
    }
  ],
  "plant": "1000",
  "startDateTime": "2026-12-10T09:00:00.000Z",
  "validityEndDateTime": "2026-12-12T09:00:00.000Z"
}
```

`fileName` is optional; the service uses `stock-lot-upload.xlsx` if it is not
provided. The end timestamp must be later than the start timestamp.

The OData preview action is available at
`POST /odata/v4/stock-lot/previewStockLotUpload` and accepts the same JSON
fields as `uploadStockLot`.

### Excel format and row mapping

The first worksheet is read. Header names are trimmed and normalized so spaces,
punctuation, and letter case do not affect matching. The required columns are:

| Data field | Required header | Other accepted headers / notes |
| --- | --- | --- |
| SLOC | `SLOC` | `LOC` |
| Order ID | `Order ID` | |
| Item | `Item` | |
| Age | `AGE` | |
| Machine | | `M/C`, `PAPER MACHINE` |
| Material number | | `Material`, `MAT NO`, `GRADE` |
| Packing | | `Packing Type` |
| Roll OD | | `OD` |
| Core type | | `Core` |
| Rolls per pack | | |
| Net weight | | `Net Wt` |
| Available quantity | | `Aval Qty` |
| Gross weight | | `Gross Wt` |
| Product code | | `Prod Code` |
| Description | | `DESC`, `DESCT` |
| Customer code | | `Customer` |

Other recognized columns include category, type code, GSM, width, length,
sales office, STO number, customer name, and stock type. Stock type is assigned
from the action's `stockType` selection during validation; it is not taken as
the authority from each row.

Rows start at Excel row 2 for error reporting. Blank rows are skipped.
Numeric cells are parsed after removing commas. A non-numeric value is retained
as an invalid number and reported during stock validation.

### Backend upload validations

Validation is performed by the backend; the workbook's own formatting or
worksheet protection is not a substitute for these checks.

1. **File:** base64 content must be present, decode to non-empty bytes, be no
   larger than 10 MiB, contain a readable Excel workbook, and include a
   worksheet and data rows.
2. **Required headers:** SLOC, Order ID, Item, and AGE must be present.
3. **Auction request:** start and end timestamps must be valid and end must be
   after start. At least one invited dealer is required; dealer IDs and names
   must be populated and IDs must be unique.
4. **Duplicate lots:** the duplicate key is Order ID + Item + Age + SLOC.
   Values are trimmed and compared case-insensitively. A duplicate is rejected
   if it occurs in the current workbook or already exists in stored Stock Lots.
   The implementation rejects the upload batch when duplicates are found.
5. **Stock type:** accepted values are `RB_ZOPN`, `RB_ZPRO`, `RB_ZPUC`, and
   `RB_ZSLO`. Their assigned stock classes are respectively P, O, U, and S.
   The short aliases `ZOPN`, `ZPRO`, `ZPUC`, and `ZSLO` are also accepted.
6. **Required row values:** Order ID, Item, Age, SLOC, and Material are
   required.
7. **Conditional material fields:** for stock classes U and S, material
   numbers beginning with R require Packing, Machine, Width, Roll OD, Core,
   and Rolls Per Pack. Material numbers beginning with S require Packing,
   Machine, Width, and Length.
8. **Numeric values:** when supplied, GSM, Width, Length, Roll OD, Rolls Per
   Pack, Net Weight, Available Quantity, and Gross Weight must be numeric.

Available quantity is **not currently enforced as a required, positive value
at upload time**; that check is present only as commented-out code. Bid
submission separately requires a valid available quantity and prevents a bid
quantity from exceeding it.

### Upload result and persisted validation errors

The action returns an `UploadResult`:

| Field | Meaning |
| --- | --- |
| `uploadBatchID` | ID of the upload batch |
| `status` | `COMPLETED` or `VALIDATION_FAILED` for the final response |
| `totalRows` | Number of parsed data rows |
| `acceptedRows` | Rows persisted on success; zero on validation failure |
| `rejectedRows` | Number of distinct Excel rows with validation errors |
| `message` | Summary message |
| `referenceNo` | Created auction reference on success |

Validation errors are also saved in `StockLotUploadErrors`, including Excel row,
field, error code, message, and (when available) the source value. File parsing
or request errors are rejected as HTTP/OData errors before a batch is created.

## Auction and bid APIs

### Dealer reads

```http
GET /odata/v4/stock-lot/getOpenAuctionReferences(customerId='CUSTOMER-001')
GET /odata/v4/stock-lot/getOpenAuctionReferencesForDealer()
GET /odata/v4/stock-lot/getSlotAuction(referenceNo='...',customerId='CUSTOMER-001')
GET /odata/v4/stock-lot/getStockLotForDealer(referenceId='...')
```

`getOpenAuctionReferences` accepts a customer ID and returns references for
auctions where that customer is invited and the auction is within its start/end
window. It returns an empty list when there are no matching references.

`getOpenAuctionReferencesForDealer` returns the same open references, but
resolves the customer ID from the authenticated token's email.

For token-resolved dealer APIs (`getStockLotForDealer`, `submitBid`,
`getOpenAuctionReferencesForDealer`, `submitBid`, `exportstocklotbid`, and
`importstocklotbid`), the email username (the part before `@`) is uppercased
and truncated to 19 characters before the ERP lookup.

`getSlotAuction` requires both values and returns the lots only if the customer
is invited to that auction. A missing or non-invited auction returns 404.

`getStockLotForDealer` takes the auction reference and derives the customer ID
from the authenticated token's email using the `Email_serach` filter against
`ZDEALER_PORTAL_SRV/User_DetailsSet`. It returns stock only when the resolved
customer is invited to that auction.

The standard `StockLots` entity read is also role-aware. Users whose only role
collection is `ITC_Dealer_RC` receive only lots from auctions where their
resolved customer ID is invited, with `stockType`, `bidPrice`, `bidQty`, and
`deliveryAddress` filled for that dealer; the dealer response omits
`floorPrice`. Users with `ITC_Dealer_RC` and any additional role collection
receive the broader response: each lot's `bids` array, with each bid's
`invitedDealer` association expanded to include `customerId` and `customerName`.
All bid statuses are included, but stock lots whose status is `APPROVED` are
omitted.

Each stock lot has its own `status`: it starts as `OPEN` on upload, changes to
`IN_PROGRESS` when a dealer submits a bid for it, and changes to `APPROVED`
when that bid is approved.

```http
GET /odata/v4/stock-lot/StockLots?$filter=auction/referenceNo eq '202612-EXAMPLE'
```

### Reviewer reads

```http
GET /odata/v4/stock-lot/getReviewerAuctionBids(referenceNo='...')
GET /odata/v4/stock-lot/getReviewerAuctionBids(referenceNo='...',customerId='CUSTOMER-001')
```

The customer ID is optional. Without it, the response combines auction lots
with invited-dealer bid details; with it, results are scoped to that invited
dealer. For each lot/dealer combination, `bidStatus` is `NOT_SUBMITTED` when
there is no bid, or the stored bid status (falling back to `SUBMITTED`) when a
bid exists. Stock lots whose status is `APPROVED` are omitted from the response.

### Submit bids

```http
POST /odata/v4/stock-lot/submitBid
Content-Type: application/json
```

```json
{
  "referenceNo": "202612-EXAMPLE",
  "bids": [
    {
      "stockLotID": "00000000-0000-0000-0000-000000000001",
      "bidPrice": 150.00,
      "bidQty": 25.000,
      "deliveryAddress": "Dealer delivery address"
    }
  ]
}
```

The dealer customer ID is resolved from the authenticated token's email; do not
send `customerId`. The `exportstocklotbid` and `importstocklotbid` APIs use the
same token-based customer resolution.

The backend requires a non-empty bid list, unique lot IDs within that list,
price and quantity greater than zero, a delivery address, an existing auction,
and an invitation for the customer. Each bid price must also be strictly
greater than that lot's stored `floorPrice`; lots without a valid floor price
cannot be bid on. Each lot must belong to the auction, have a numeric available
quantity, and have enough quantity for the bid. A closed or expired auction
returns 409. An invited dealer may submit one bid per stock lot; submitting
again for the same lot returns 409. Different invited dealers may each submit
a bid for the same stock lot.

### Download and upload bid workbooks

Download a bid workbook using the custom HTTP route:

```http
GET /stock-lot/downloadBidExcel?referenceNo=...&customerId=CUSTOMER-001
```

The workbook contains the invited customer's lots and any existing bids. The
editable columns are Bid Quantity, Bid Price, and Delivery Address.

Upload a completed workbook using:

```http
POST /stock-lot/importstocklotbid
Content-Type: multipart/form-data
```

Include `file` (the workbook) and `referenceNo` as form fields; the dealer is
resolved from the authenticated token's email.
The first worksheet must contain Stock Lot ID, Bid Quantity, Bid Price, and
Delivery Address columns. The backend parses the workbook and forwards its bid
rows through the same `submitBid` validation and persistence path. A dealer who
has already submitted a bid for that auction cannot submit another workbook.

### Approve a bid

```http
POST /odata/v4/stock-lot/approveBid
Content-Type: application/json
```

```json
{
  "referenceNo": "202612-EXAMPLE",
  "customerId": "CUSTOMER-001",
  "stockLotID": "00000000-0000-0000-0000-000000000001"
}
```

The customer must be invited, the lot must belong to the auction, and a bid
must exist for that customer and lot. A successful call sets the bid status to
`APPROVED` and attempts to send the existing approval email to the invited
dealer's `customerEmail`. The response includes `emailSent`; it is `false` if
the dealer has no email address or the mail service fails. Email failure does
not roll back the approval.

## Status reference

Statuses currently used by the implementation are:

| Record / response | Status | Meaning |
| --- | --- | --- |
| Upload batch | `PROCESSING` | Set after the batch record is inserted while validations run |
| Upload batch | `VALIDATION_FAILED` | Validation stopped the upload; errors are persisted |
| Upload batch | `COMPLETED` | Auction, invitations, and lots were saved |
| Auction | `UPLOADED` | Auction created; before its start time |
| Auction | `OPEN` | Start time reached and validity end is still in the future |
| Auction | `CLOSED` | Validity end reached |
| Stock lot | `OPEN` | Lot created during upload |
| Stock lot | `IN_PROGRESS` | Dealer submitted a bid for the lot |
| Stock lot | `APPROVED` | Reviewer approved a bid for the lot |
| Stored bid | `SUBMITTED` | Bid saved |
| Stored bid | `APPROVED` | Reviewer approved the bid |
| Reviewer response only | `NOT_SUBMITTED` | No bid exists for this lot and invited dealer |

`NOT_SUBMITTED` is a response value, not a persisted bid status.
There are no current persisted `REJECTED`, `CANCELLED`, or `PENDING_APPROVAL`
transitions in this service.

The database CDS comment describes a broader upload-batch lifecycle
(`RECEIVED`, `VALIDATING`, `READY_TO_IMPORT`, and `FAILED` as well). Those
statuses are **not set by the current upload handler**, which uses
`PROCESSING`, `VALIDATION_FAILED`, and `COMPLETED`.

## Number generation and data model

An auction reference is generated from the upload year/month plus a random
suffix. Lot numbers use a per-plant, per-stock-class, per-business-date
sequence. The current lot-number format is illustrative:

```text
<first character of plant><stock class><six-digit sequence><YYYYMMDD>
```

The sequence is maintained in `StockLotNumberRanges`. The relevant records
are:

- `UploadBatches`: upload filename, user, timestamps, counters, and outcome.
- `StockLotAuctions`: reference number, time window, status, and bid count.
- `StockLotInvitedDealers`: customer IDs/names associated with an auction.
- `StockLots`: validated source fields and generated lot number.
- `StockLotBids`: one bid per invited dealer and stock lot.
- `StockLotBidHistory`: retains snapshots from earlier bid replacements. New
  repeat submissions for the same dealer and stock lot are rejected and do
  not create additional history rows.
- `StockLotUploadErrors`: row-level validation issues.

## Email and ERP/system-data gaps

These are current implementation gaps to account for when planning the
remaining work.

### Email notifications

- Upload does not send an email to invited dealers or the uploader.
- Bid submission and auction opening/closing do not send emails.
- Bid approval attempts to notify the invited dealer using the email address
  stored in `StockLotInvitedDealers.customerEmail`. The notification uses the
  `PSPD_BTP_Mail` destination to call Microsoft Graph
  `/users/{sender}/sendMail`; mail delivery failure does not roll back approval.
- Configure the destination with `OAuth2ClientCredentials` and set
  `PSPD_BTP_MAIL_SENDER` to the sending mailbox's user principal name or email.
  The Microsoft application needs the Graph application `Mail.Send` permission
  with admin consent. Keep client credentials in the destination, not code.
- `StockLotInvitedDealers` stores customer ID, name, and the optional email
  address provided at upload.
- The repository's standalone scheduled email example is not connected to
  `StockLotService` and does not provide a Stock Lot notification flow.
- Upload notifications, templates for other events, and retry behavior remain
  to be defined and implemented.

### Status handling

- The status values currently in use are listed above; broader statuses in the
  database comment are not implemented by the upload handler.
- There is no separate rejected-bid transition or notification status.
- A second bid submission by the same invited dealer for an auction is rejected
  with HTTP 409; existing bid values are not changed.
- Reviewer approval sets `APPROVED`, but the handler does not implement other
  review outcomes or an explicit approval workflow state.
- If distinct business statuses are required, define their meanings and
  allowed transitions before changing persisted values or client behavior.

### Backend validation against ERP/system data

- Upload currently validates the workbook and the application's stored Stock
  Lots. It does **not** validate order/item/customer data against live ERP
  records.
- `validateERPOrders` contains intended checks for sales-order existence,
  item existence, and optional customer match, but its call in the upload
  handler is commented out.
- The ERP connector attempts to connect to `ERP_SALES`, but the actual OData
  entity/property mapping is not configured; the connector currently throws
  `ERP Sales Order OData mapping is not configured`.
- The `itc.system.System` entity contains system name, label, and URL, while
  portal ERP configuration uses codes, destination names, and active flags.
  The Stock Lot upload validation does not read either model to select a
  system/destination. `SystemService.connectSystem` is a separate service and
  is not called by Stock Lot upload.
- Consequently, ERP-backed validation is **not active**. Enabling it requires
  the target system and its service metadata/destination mapping, then wiring
  the validation into the upload transaction and defining how remote-system
  outages affect an upload. The current local validations remain the only
  active business-data checks.
