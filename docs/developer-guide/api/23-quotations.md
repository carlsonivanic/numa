# Quotations API

Surat Penawaran (price quotations) for clients. A quotation is **not** an accounting document: no endpoint here ever creates or changes a journal or transaction. Converting a quotation creates a `DRAFT` invoice (no journal either). Mirrors the web UI at `/quotations`.

All endpoints require `Authorization: Bearer <token>`. Quotations reuse the invoice scopes: read endpoints need `invoices:read`; write endpoints need `invoices:write`. The token user's role must also hold the operation's permission: create and convert `INVOICE_CREATE`; update, delete, accept, reject, duplicate `INVOICE_EDIT`; send `INVOICE_SEND` (see [Authentication](01-authentication.md#scopes-and-authorization)).

Base URL: `/api/quotations`. Identify quotations by `quotationNumber` (for example `QUO-202601-0001`), not by UUID.

## Status flow

```
DRAFT --send--> SENT --accept--> ACCEPTED
                 |  \--reject--> REJECTED
                 +--(valid_until passed, daily job)--> EXPIRED --accept/reject--> ...
```

| Action | Allowed from |
|---|---|
| update, delete | `DRAFT` |
| send | `DRAFT` with at least one line |
| accept, reject | `SENT`, `EXPIRED` |
| convert | `SENT`, `ACCEPTED`, `EXPIRED`, and no invoice yet |
| duplicate | any status |

A quotation converted to an invoice stays `ACCEPTED` and keeps the link; at most one invoice per quotation. Violations return `409 CONFLICT` with an Indonesian service message. Unknown number: `404 NOT_FOUND`. Validation: `400` (`VALIDATION_ERROR` or `INVALID_REQUEST`).

## Quotation object

```json
{
  "id": "…",
  "quotationNumber": "QUO-202601-0001",
  "clientId": "…", "clientCode": "CL-001", "clientName": "PT Pelanggan",
  "quotationDate": "2026-03-01", "validUntil": "2026-03-31",
  "subject": "Penawaran jasa", "intro": "…", "terms": "Bayar 14 hari", "notes": "internal",
  "amount": 2500000.00, "taxAmount": 220000.00, "totalAmount": 2720000.00,
  "status": "ACCEPTED",
  "sentAt": "…", "acceptedAt": "…", "rejectedAt": null, "rejectionReason": null,
  "invoiceId": "…", "invoiceNumber": "INV-202603-0004",
  "createdAt": "…",
  "lines": [
    { "id": "…", "description": "Konsultasi", "quantity": 2, "unitPrice": 1000000, "taxRate": 11,
      "taxAmount": 220000, "amount": 2000000, "productId": "…", "productCode": "SVC-1" }
  ]
}
```

`invoiceId` / `invoiceNumber` are `null` until converted. `notes` is internal and never printed.

## List

```http
GET /api/quotations?status=SENT&clientId=…&page=0&size=20
```

`status` (case-insensitive: DRAFT, SENT, ACCEPTED, REJECTED, EXPIRED) and `clientId` are optional. Standard [pagination](07-pagination.md) shape.

## Get

```http
GET /api/quotations/{number}
```

## Create

```http
POST /api/quotations
```

```json
{
  "clientCode": "CL-001",
  "quotationDate": "2026-03-01",
  "validUntil": "2026-03-31",
  "subject": "Penawaran jasa",
  "terms": "Bayar 14 hari",
  "lines": [
    { "description": "Konsultasi", "quantity": 2, "unitPrice": 1000000, "taxRate": 11, "productCode": "SVC-1" },
    { "description": "Setup", "unitPrice": 500000 }
  ]
}
```

- Client: `clientId` or `clientCode` (one required). `quotationDate` is required.
- `validUntil` is optional; when omitted it is `quotationDate` plus the default validity days from Pengaturan > Perusahaan. It must not be before `quotationDate` (`400`).
- `quotationNumber` is optional; when blank the service generates `QUO-yyyyMM-nnnn`. A duplicate number returns `400`.
- Lines use the same shape as invoice lines: `quantity` defaults to 1, `unitPrice` to 0, `taxRate` in percent; product by `productId` or `productCode` (optional; unknown product is `404`).
- Returns `201` with status `DRAFT`. The status in the body is ignored.

## Update (draft only)

```http
PUT /api/quotations/{number}
```

Same body as create. Lines are replaced wholesale. The number in the URL is kept. The project link is not exposed by this API; updating clears any project set in the web UI. Non-draft returns `409`.

## Send, accept, reject

```http
POST /api/quotations/{number}/send
POST /api/quotations/{number}/accept
POST /api/quotations/{number}/reject
```

Each returns `200` with the updated quotation. `reject` takes an optional body `{ "reason": "Terlalu mahal" }`. Sending only marks the quotation `SENT` (`sentAt`); no email is sent. Print/PDF is a web feature (`/quotations/{number}/print`).

## Convert to invoice

```http
POST /api/quotations/{number}/convert
```

Creates a `DRAFT` invoice with the client, project and all lines of the quotation (invoice date today, due date today + 30 days, notes "Dari penawaran QUO-…"). Returns `201`:

```json
{ "quotationNumber": "QUO-202603-0001", "invoiceId": "…", "invoiceNumber": "INV-202603-0004" }
```

The quotation becomes `ACCEPTED`. A second call returns `409`. Send the invoice with the [invoices API](20-invoices.md) when ready (that step creates the revenue-recognition drafts).

## Duplicate

```http
POST /api/quotations/{number}/duplicate
```

Returns `201` with a new `DRAFT` quotation (new number, today's date, recomputed `validUntil`, lines copied). Use it to revise a sent or rejected quotation.

## Delete

```http
DELETE /api/quotations/{number}
```

`204` for `DRAFT`, `409` otherwise.
