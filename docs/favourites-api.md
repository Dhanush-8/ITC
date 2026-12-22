# Favourites API

The `userId` value is obtained from
`getLoggedInUserCustomerId()` and assigned on creation. Reads, updates, and
deletes are restricted to that customer ID. Users who resolve to the same ERP
customer ID share the same favourites. A `userId` filter may be included in a
request, but the service always applies the resolved customer ID as an
additional restriction.

Base URL:

```text
/odata/v4/favourites/Favourites
```

## Create

```http
POST /odata/v4/favourites/Favourites
Content-Type: application/json
```

```json
{
  "moduleName": "SalesOrder",
  "favouriteName": "Standard 100gsm order",
  "customerId": "508117",
  "customerName": "Example Customer",
  "materialNumber": "S115012023",
  "packingType": "SH",
  "width": 60,
  "length": 77,
  "orderQuantity": 3,
  "fullTruck": true
}
```

Do not send `userId`; the service obtains it from `getLoggedInUserCustomerId()`.

## Read by module

```http
GET /odata/v4/favourites/Favourites?$filter=moduleName eq 'SalesOrder'
```

To specify the user as well, the filter can include both values. The `userId`
value must be the customer ID returned by `getLoggedInUserCustomerId()`. The
service still applies that resolved ID as an ownership restriction:

```http
GET /odata/v4/favourites/Favourites?$filter=moduleName eq 'SalesOrder' and userId eq '508117'
```

## Update

```http
PATCH /odata/v4/favourites/Favourites(<ID>)
Content-Type: application/json
```

```json
{
  "favouriteName": "Updated order favourite"
}
```

## Delete

```http
DELETE /odata/v4/favourites/Favourites(<ID>)
```
