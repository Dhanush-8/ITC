# Stock Lot Auction API and Validation Reference

This guide documents the current Stock Lot upload and dealer-bidding flow. The
service and database use the name **Stock Lot** (`StockLotService`); “stock-slot”
is treated here as a reference to that feature.

Validation details below reflect the active implementation. ERP order lookup
and SAP floor-price simulation are part of upload validation; item matching and
customer-code matching against ERP are not currently enforced.

## Service and routes

| Item | Value |
| --- | --- |
| CAP service | `StockLotService` |
| OData V4 base URL | `/odata/v4/stock-lot` |
| Additional HTTP routes | `/api/stock-lot` |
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

Bid approval attempts to send an email to the invited dealer. Email delivery
failure does not roll back the approval.

## Uploading stock lots

### Multipart HTTP upload

`POST /api/stock-lot/uploadStockLot` accepts multipart form data. The file must use the
field name `file`. Other form fields are:

| Field | Required | Meaning |
| --- | --- | --- |
| `stockType` | Yes for successful validation | Stock type selected for all uploaded rows |
| `invitedDealers` | Yes | JSON array of `{ "customerId": "...", "customerName": "...", "customerEmail": "..." }`; email is optional |
| `plant` | Yes for SAP simulation and lot-number generation | Plant code; when supplied, it is applied to every parsed row |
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

Call `POST /api/stock-lot/previewStockLotUpload` with the same multipart fields to
validate the workbook before saving. A successful preview returns
`READY_TO_SAVE`, normalized invited dealers, and the proposed stock-lot rows.
Validation failures return `VALIDATION_FAILED` with row-level `errors`. Preview
does not create an upload batch, auction, invitations, stock lots, or reserve
lot numbers. Generated lot numbers and the auction reference are assigned only
when the client calls `/api/stock-lot/uploadStockLot`.

The upload action validates again when saving, so changes made after preview
cannot bypass validation.

### Upload template download

The template is served as a raw Excel response through the authenticated
Express route, avoiding OData binary response processing:

```http
GET /api/stock-lot/downloadStockLotUploadTemplate
```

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
| Roll OD | | `ROOL_OD`, `OD` |
| Core type | | `Core` |
| Rolls per pack | | |
| Net weight | | `Net Wt` |
| Available quantity | | `Aval Qty` |
| Gross weight | | `Gross Wt` |
| Product code | | `Prod Code` |
| Description | | `DESC`, `DESCT` |
Other accepted optional columns include category (`Category`, `CATGRY`,
`CAT`), type code (`TYPE_CODE`, `TYPE CODE`), GSM, width, length, sales office,
and STO number. `REJ_REASON` and `NO_OF_BATCH` are accepted but ignored. The
stock type comes from the action's `stockType` parameter; it is not read from a
worksheet column. Headers such as `Customer`,
`Customer Code`, `Customer Name`, and `StockType` are not currently accepted
and cause an unexpected-column error.

Rows start at Excel row 2 for error reporting. Blank rows are skipped.
Header matching ignores case, spaces, and punctuation. Numeric cells are
parsed after removing commas. A non-numeric value is retained as an invalid
number and reported during stock validation.

### Backend upload validations

Validation is performed by the backend; the workbook's own formatting or
worksheet protection is not a substitute for these checks.

Upload and preview use the same validation pipeline. The upload action repeats
validation before persisting, so a prior successful preview does not authorize
changed data.

1. **Request fields and bidding window**
   - `startDateTime` and `validityEndDateTime` must parse as timestamps, and
     the end must be later than both the start and the current time. A start
     time in the past is accepted as long as the auction has not expired.
   - `invitedDealers` must be a non-empty array. Each dealer needs a non-empty
     `customerId` and `customerName`; customer IDs must be unique in the
     request. `customerEmail` is optional and trimmed.
   - `plant` must be provided for SAP price simulation and lot-number
     generation. If supplied, it is applied to every parsed row.
2. **File and workbook**
   - The file must be present as base64 (a data-URL prefix is accepted), decode
     to non-empty bytes, be at most 10 MiB, and parse as an Excel workbook.
   - The workbook must contain a worksheet and data rows; the first worksheet
     is used.
   - Required headers are SLOC (or LOC), Order ID, Item, and AGE. Unknown
     non-empty headers are rejected.
3. **Row values and numbers**
   - Order ID, Item, Age, SLOC, and Material are required for every row.
   - When stock class is U or S, material numbers beginning with R require
     Packing, Machine, Width, Roll OD, Core, and Rolls Per Pack. Material
     numbers beginning with S require Packing, Machine, Width, and Length.
   - GSM, Width, Length, Roll OD, Rolls Per Pack, Net Weight, Available
     Quantity, and Gross Weight must be numeric when supplied. Commas are
     removed before numeric parsing. Each supplied numeric value must also be
     greater than zero.
   - The SAP simulation additionally requires a plant and a present, numeric
     Available Quantity for every row. Invalid or nonpositive quantity skips
     the SAP simulation and is reported as a row validation error.
4. **Stock type and reference data**
   - The selected type is normalized to uppercase. `ZOPN`, `ZPRO`, `ZPUC`,
     and `ZSLO` are aliases for `RB_ZOPN`, `RB_ZPRO`, `RB_ZPUC`, and
     `RB_ZSLO`.
   - The normalized stock type must exist and be active in `StockLotTypes`.
     The seeded stock classes are P, O, U, and S, respectively.
   - A supplied Machine must match a code or description in `PaperMachine`;
     supplied Packing must match a code or description in `SubPacking`.
     The conditional material rules above determine when those fields are
     required; lookup validation applies whenever a value is supplied.
5. **Duplicate lots**
   - The duplicate key is Order ID + Item + Age + SLOC. Each component is
     trimmed and compared case-insensitively.
   - A duplicate within the workbook or against an existing Stock Lot is a
     validation error. Rows missing any part of the key are handled by the
     required-field checks instead.
6. **ERP order check**
   - For the PSPD ERP, unique non-empty Order IDs are looked up through the
     dealer-portal sales-order service. An order not returned by ERP produces
     an `ORDER_NOT_FOUND` row error.
   - A customer-code mismatch is not checked. Although ERP items are fetched,
     the current validator does not compare the uploaded Item with those items.
   - An unsupported ERP returns HTTP 501. ERP lookup failures return HTTP 502;
     these request-level failures occur before the upload batch is created.
7. **SAP floor-price simulation**
   - If ERP order validation has no errors, rows are simulated in groups of up
     to 10. SAP must return a finite `ZFLP` floor price for each row/item.
   - A missing or invalid floor price is a row validation error. A simulation
     service failure returns HTTP 502 before batch creation.

If duplicate errors are found, the row/reference-data checks return early for
that upload, though the earlier ERP and price-simulation preparation may
already have run. Validation errors produced by the upload pipeline are saved
with a `VALIDATION_FAILED` batch and no lots are persisted. File, request, or
external-service failures rejected before batch creation do not create an
upload batch.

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
field, error code, message, and (when available) the source value (truncated to
255 characters). `excelRow: 0` identifies a request-level validation issue.
`rejectedRows` counts distinct workbook row numbers with errors. Any validation
error rejects the entire batch: `acceptedRows` is zero and no auction, dealer
invitation, or stock lot is saved.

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
      "deliveryAddress": "Dealer delivery address",
      "consignee": "Consignee name (optional)"
    }
  ]
}
```

The dealer customer ID is resolved from the authenticated token's email; do not
send `customerId`. The email username is uppercased and truncated to 19
characters for the ERP `Email_serach` lookup. The `exportstocklotbid` and
`importstocklotbid` service operations use the same token-based lookup.

#### Submit-bid validations

The backend validates the entire bid list before inserting bid rows:

1. `referenceNo` is required. The authenticated user must have an email claim,
   and the ERP lookup must resolve exactly one customer ID (missing email,
   invalid email, no customer, or multiple customers are rejected).
2. `bids` must be a non-empty array.
3. Every item must have a non-empty `stockLotID`; lot IDs must be unique within
   the request.
4. `bidPrice` and `bidQty` are converted to numbers and must be finite and
   greater than zero. `bidPrice` must be strictly greater than the lot's
   stored `floorPrice`.
5. `deliveryAddress` must be non-empty after trimming. `consignee` is optional;
   it is trimmed and stored as `null` when empty.
6. The auction and an invitation for the resolved dealer must exist. Each lot
   must exist within that auction.
7. The lot must have a present, finite `floorPrice` and available quantity.
   The bid quantity must not exceed the available quantity.
8. A bid for the same dealer and lot cannot already exist. That conflict
   returns HTTP 409; a different invited dealer can bid on the same lot.
9. A missing auction/invitation or lot returns HTTP 404. Invalid input, floor
   price, or quantity returns HTTP 400. A closed or expired auction returns
   HTTP 409 and is marked `CLOSED`.
10. Bids are accepted only when the auction status is `OPEN` and its start
    time has arrived. An `UPLOADED` auction or one with a future/missing start
    time returns HTTP 409.

The action does not reject a lot based on its own status.

The uniqueness rule is per dealer and stock lot, not one submission per
auction. The same dealer can submit another request for a different lot in
that auction; `bidsReceived` increments only on their first bid for that
auction.

### Download and upload bid workbooks

Download a bid workbook using the custom HTTP route:

```http
GET /api/stock-lot/downloadBidExcel?referenceNo=...
```

The dealer is resolved from the authenticated token; do not pass
`customerId`. The workbook contains the invited customer's lots and any
existing bids. The editable columns are Bid Quantity, Bid Price, Delivery
Address, and Consignee.

Upload a completed workbook using:

```http
POST /api/stock-lot/importstocklotbid
Content-Type: multipart/form-data
```

Include `file` (the workbook) and `referenceNo` as form fields; the dealer is
resolved from the authenticated token's email.
The first worksheet must contain Stock Lot ID, Bid Quantity, Bid Price, and
Delivery Address columns. Consignee is optional, including for older workbook
templates. The backend parses the workbook and forwards its bid rows through
the same validation and persistence path. A successful workbook import does
not close the auction; auction closure is driven by expiry.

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
| Auction | `UPLOADED` | Recognized pre-open status; the periodic updater changes it to `OPEN` when the start time is reached |
| Auction | `OPEN` | Status assigned by the current upload handler; also used after a `UPLOADED` auction reaches its start time |
| Auction | `CLOSED` | Validity end reached; the periodic updater closes it, or a bid attempt marks it closed immediately after expiry |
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
- `StockLotBidHistory`: defined in the persistence model, but the current bid
  submission handler does not write history records.
- `StockLotUploadErrors`: row-level validation issues.

## Remaining validation limitations and notifications

### Email notifications

- Upload and bid submission do not send email notifications.
- Auction opening/closing does not send email notifications.
- Bid approval attempts to notify the invited dealer using the email address
  stored in `StockLotInvitedDealers.customerEmail`. The notification uses the
  `PSPD_BTP_Mail` destination to call Microsoft Graph
  `/users/{sender}/sendMail`; mail delivery failure does not roll back approval.
- The destination is expected to use `OAuth2ClientCredentials`; the Microsoft
  application needs the Graph application `Mail.Send` permission with admin
  consent. The current utility declares `PSPD_BTP_MAIL_SENDER` but hard-codes
  the sender instead of reading that environment variable. Keep credentials
  in the destination, not code.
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
- A second bid for the same lot by the same invited dealer is rejected with
  HTTP 409; a bid for a different lot in that auction is allowed.
- Reviewer approval sets `APPROVED`, but the handler does not implement other
  review outcomes or an explicit approval workflow state.
- If distinct business statuses are required, define their meanings and
  allowed transitions before changing persisted values or client behavior.

### ERP and validation boundaries

- PSPD upload validation performs a live sales-order existence lookup and SAP
  price simulation through the `ZDEALER_PORTAL_SRV` connection selected by
  the request ERP context. Other ERP selections are not implemented and return
  HTTP 501.
- The sales-order lookup currently does not compare the uploaded item number
  with ERP order items or enforce a customer-code match. Do not treat either
  as validated.
- A missing order or simulated floor price is a row validation error. An
  external ERP/SAP request failure is a request-level error; it is not returned
  as a row error and does not create an upload batch.
- Numeric upload validation requires supplied numeric measurements and
  Available Quantity to be greater than zero, but does not enforce additional
  upper business limits. Bid submission separately requires a positive bid
  quantity and prevents it from exceeding the stored available quantity.
