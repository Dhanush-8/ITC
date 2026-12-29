# Dealer Portal: Claims API for the UI team

Base path: `/odata/v4/finance` (OData V4, JSON)

Status on 29 Dec 2026: submit is accepted by SAP in dev, but the SAP claim number
is not returned yet. File upload to SAP DMS is built but not yet tested against
the real system. Items marked **Open** below may still change.

## Before you start

- The user must be logged in and have a claims role. Without one, the APIs return
  `403`. Reading needs `Claim.Read`; searching, submitting and uploading need
  `Claim.Submit`.
- Dealers can only use their own customer number. If `customer` is left out, the
  backend fills in the dealer's own number. Internal users must send it.
- Dates are `YYYY-MM-DD`.
- Send amounts and quantities as numbers. `Claims` and `ClaimItems` return them
  as strings, for example `"1000.00"`.
- Send only the fields listed here. An unknown field returns `400`.

## Screen flow

1. Load the dropdowns
2. Search invoices
3. Submit the claim, and keep the returned `ID`
4. For each file, create the attachment and then upload its content
5. Show the claim

## 1. Dropdowns

| Data | Request | Fields |
| --- | --- | --- |
| Claim types | `GET /ClaimTypes` | `code`, `description` |
| Sub claim types | `GET /SubClaimTypes?$filter=claimType_code eq '01'` | `code`, `description` |
| Business areas | `GET /BusinessAreas` | `code`, `description` |

Reload the sub claim types whenever the claim type changes.

## 2. Search invoices

`POST /searchClaimInvoices`

```json
{
  "criteria": {
    "customer": "42",
    "claimType": "01",
    "subClaimType": "02",
    "businessArea": "2000",
    "docDateFrom": "2025-12-18",
    "docDateTo": "2026-12-29"
  }
}
```

| Field | Type | Required |
| --- | --- | --- |
| `customer` | String | Yes (filled in for dealers) |
| `claimType` | String(2) | Yes |
| `subClaimType` | String(2) | Yes |
| `businessArea` | String | Yes, send the code |
| `docDateFrom`, `docDateTo` | Date | Yes |
| `invoicingLocation` | String | No |
| `consignee`, `product` | String | No, partial match |
| `invoiceNumbers`, `gstInvoiceNumbers` | Array of String | No |

The rows are in `value`. An empty array means no invoices matched.

```json
{
  "value": [
    {
      "businessArea": "2000",
      "invoicingLocation": "3000",
      "docNo": "900113654",
      "deliveryNo": "80174190",
      "itemNo": "000020",
      "docDate": "2026-09-16",
      "consignee": "42",
      "product": "RCBGB0250",
      "staxType": "SGST",
      "gstInvoiceNo": "1111227"
    }
  ]
}
```

These fields are also in each row but have no data yet: `invAmount`, `invQty`,
`claimQty`, `claimHistory`, `claimBasis`, `claimStatus`, `paymentStatus`,
`complaintRefNo`, `crmRefNo`. `relaunch` and `recentRejected` are always `false`.

## 3. Submit a claim

`POST /submitClaim`

This creates a claim in SAP. Disable the Submit button while the request is
running, and do not retry automatically.

```json
{
  "claim": {
    "customer": "42",
    "claimType": "01",
    "subClaimType": "02",
    "businessArea": "2000",
    "remarks": "Price difference",
    "items": [
      {
        "customerName": "CH JAVA & COMPANY",
        "shipToName": "CH JAVA & COMPANY",
        "salesOrg": "1000",
        "businessArea": "2000",
        "businessPlace": "TEGA",
        "salesOffice": "1300",
        "plant": "3000",
        "billingType": "ZPRI",
        "invoiceType": "X",
        "invoiceNo": "900113654",
        "itemNo": "000020",
        "invoiceDate": "2026-09-16",
        "consignee": "42",
        "invoiceQty": 0.2194,
        "salesUnit": "TO",
        "actualUnit": "KG",
        "invoiceAmount": 18828,
        "netValue": 15797,
        "staxType": "SGST",
        "product": "RCBGB0250",
        "claimValue": 1000
      }
    ]
  }
}
```

### Claim fields

| Field | Type | Required |
| --- | --- | --- |
| `customer` | String | Yes (filled in for dealers) |
| `claimType` | String(2) | Yes |
| `subClaimType` | String(2) | Yes, must belong to the claim type |
| `businessArea` | String | Yes, send the code |
| `items` | Array | Yes, at least one |
| `remarks` | String(1000) | No |
| `debitNoteNo` | String(30) | No |
| `debitNoteDate` | Date | No |
| `debitNoteAmount`, `debitNoteAmountGst` | Decimal(15,2) | No, not negative |

### Item fields

| Field | Type | Required | Take it from |
| --- | --- | --- | --- |
| `invoiceNo` | String(30) | Yes | Search: `docNo` |
| `itemNo` | String(10) | Yes | Search: `itemNo` |
| `claimValue` | Decimal(15,2) | Yes, more than 0 | User input |
| `businessArea` | String | No | Search: `businessArea` |
| `invoicingLocation` | String(100) | No | Search: `invoicingLocation` |
| `gstInvoiceNo` | String(30) | No | Search: `gstInvoiceNo` |
| `deliveryNo` | String(30) | No | Search: `deliveryNo` |
| `invoiceDate` | Date | No | Search: `docDate` |
| `consignee` | String(50) | No | Search: `consignee` |
| `product` | String(40) | No | Search: `product` |
| `staxType` | String(4) | No | Search: `staxType` |
| `claimQty` | Decimal(15,6) | No | User input |
| `claimBasis` | String(30) | No | User input |
| `amount`, `otherCharges` | Decimal(15,2) | No | User input |
| `crmRefNo` | String(50) | No | User input |
| `cenvat` | Boolean | No | User input |
| `customerName`, `shipToName` | String(30) | No | **Open** |
| `salesOrg`, `businessPlace`, `salesOffice`, `plant` | String(4) | No | **Open** |
| `billingType` | String(4) | No | **Open** |
| `invoiceType` | String(1) | No | **Open** |
| `salesUnit`, `actualUnit` | String(3) | No | **Open** |
| `invoiceQty` | Decimal(15,6) | No | **Open** |
| `invoiceAmount`, `netValue` | Decimal(15,2) | No | **Open** |

**Open:** SAP uses these fields, but the search does not return them yet. Do not
ask the user to type them or hardcode the sample values. The backend team will
confirm where they come from.

The same `invoiceNo` and `itemNo` cannot appear twice in one claim.

### Response `200`

```json
{
  "ID": "41045c4f-c638-4e86-ae0b-6af02633f8eb",
  "claimNo": null,
  "claimYear": null,
  "status": "Pending",
  "totalAmount": 1000
}
```

Use `ID` for attachments and for opening the claim. **Open:** `claimNo` and
`claimYear` can be `null` for now, so the screen must handle an empty claim number.

## 4. Attachments

At most 3 files per claim, 10 MB each. Every file needs two calls.

**Step 1:** `POST /ClaimDocuments`

```json
{
  "claim_ID": "<ID from submitClaim>",
  "fileName": "debit-note.pdf",
  "mediaType": "application/pdf"
}
```

Returns `201`. Keep the `ID` from this response; it is the attachment ID.

**Step 2:** `PUT /ClaimDocuments(<attachment ID>)/content`

- Header: `Content-Type: application/pdf` (the file's own type)
- Body: the raw file, not form-data, Base64 or JSON

Returns `204` with no body.

If step 2 fails, repeat only step 2 with the same attachment ID.

**View a file:** `GET /ClaimDocuments(<attachment ID>)/content`

`dmsDocumentID` and the other `dms...` fields are read-only. Do not send them.

## 5. View claims

- List: `GET /Claims?$orderby=createdAt desc`
- One claim: `GET /Claims(<ID>)?$expand=items,documents`

Main fields: `ID`, `claimNo`, `customer`, `claimType_code`, `subClaimType`,
`businessArea`, `submittedOn`, `totalAmount`, `currency`, `status`, `remarks`,
`items`, `documents`.

`status` is `Pending`, `Approved` or `Rejected`. New claims are `Pending`; status
updates from SAP are not connected yet.

`getClaims()` and `getClaim()` return dummy data. Use `Claims` for real claims.

## Errors

One error:

```json
{
  "error": {
    "code": "CLAIM_INVALID_SUB_CLAIM_TYPE",
    "message": "Sub claim type '09' is not valid for claim type '01'",
    "target": "claim/subClaimType"
  }
}
```

Several errors at once (`code` is `MULTIPLE_ERRORS`, one entry per field):

```json
{
  "error": {
    "code": "MULTIPLE_ERRORS",
    "message": "Multiple errors occurred, see details below.",
    "details": [
      {
        "code": "CLAIM_FIELD_REQUIRED",
        "message": "Business area is required",
        "target": "claim/businessArea"
      }
    ]
  }
}
```

Use `target` to highlight the field.

| Status | Meaning | What the UI should do |
| --- | --- | --- |
| `400` | Missing or invalid data | Show the message next to the field |
| `401` | Not logged in, or the session expired | Ask the user to log in again |
| `403` | No claims role, or another customer's number | Show "You do not have access" |
| `404` | Claim or attachment not found, or no customer linked to the user | Show the message |
| `413` | File larger than 10 MB | Ask for a smaller file |
| `422` | SAP refused the claim | Show the message, it contains SAP's reason |
| `423` | Claim submission is locked for now | Show the message |
| `502` | SAP could not be reached, or it failed | Show a general error. In BTP the message is only "Bad Gateway" |

After a `502` on submit, check with the backend team before the user submits again.
