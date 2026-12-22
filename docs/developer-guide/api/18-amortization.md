# Amortization API

Create and run amortization schedules: prepaid expenses, unearned revenue (customer paid upfront), accrued revenue and intangible assets. Creating a schedule generates one PENDING entry per period; posting an entry creates and posts the journal for that period.

All endpoints require `Authorization: Bearer <token>`. Reads need the `amortization:read` scope; writes need `amortization:write`. The token user's role must also hold the operation's permission: create `AMORTIZATION_CREATE`, cancel/delete `AMORTIZATION_EDIT`, post/skip/post-all `AMORTIZATION_POST` (see [Authentication](01-authentication.md#scopes-and-authorization)).

Base URL: `/api/amortization`

## Journal Direction

| `scheduleType` | `sourceAccountCode` | `targetAccountCode` | Posting an entry |
|----------------|---------------------|---------------------|------------------|
| `PREPAID_EXPENSE` | Prepaid asset | Expense | Dr target / Cr source |
| `INTANGIBLE_ASSET` | Accumulated amortization | Amortization expense | Dr target / Cr source |
| `UNEARNED_REVENUE` | Unearned revenue (liability) | Revenue | Dr source / Cr target |
| `ACCRUED_REVENUE` | Accrued receivable | Revenue | Dr source / Cr target |

The journal date is the entry's `periodEnd`.

## List Schedules

```http
GET /api/amortization/schedules?status=ACTIVE&scheduleType=UNEARNED_REVENUE&search=&page=0&size=20
```

All filters optional. `status`: `ACTIVE`, `COMPLETED`, `CANCELLED`. `search` matches code and name. Response is the standard paged shape (`items`, `totalElements`, `totalPages`, `currentPage`, `pageSize`); `items[].entries` is `null` here, fetch the detail for entries.

## Get Schedule

```http
GET /api/amortization/schedules/{id}
```

## Create Schedule

```http
POST /api/amortization/schedules
```

```json
{
  "code": "SUB-2026-001",
  "name": "Langganan tahunan PT Maju",
  "description": "Dibayar di muka 12 bulan",
  "scheduleType": "UNEARNED_REVENUE",
  "sourceAccountCode": "2.1.04",
  "targetAccountCode": "4.1.02",
  "totalAmount": 12000000,
  "startDate": "2026-01-01",
  "endDate": "2026-12-31",
  "frequency": "MONTHLY",
  "autoPost": false,
  "postDay": 1
}
```

| Field | Required | Description |
|-------|----------|-------------|
| `code` | yes | Unique, max 50 chars (`400` when it exists) |
| `name` | yes | Max 255 chars |
| `scheduleType` | yes | `PREPAID_EXPENSE`, `UNEARNED_REVENUE`, `INTANGIBLE_ASSET`, `ACCRUED_REVENUE` |
| `sourceAccountCode`, `targetAccountCode` | yes | Chart of accounts codes, must differ. Unknown code returns `404` |
| `totalAmount` | yes | Positive |
| `startDate`, `endDate` | yes | ISO dates; start must be before end |
| `frequency` | yes | `MONTHLY` or `QUARTERLY` |
| `autoPost` | no | Let the batch job post due entries; default false |
| `postDay` | no | 1-28, default 1 |
| `description` | no | |

Response `201` with the schedule detail. 12,000,000 over 12 months gives 12 entries of 1,000,000; the last period takes any rounding remainder.

```json
{
  "id": "…", "code": "SUB-2026-001", "scheduleType": "UNEARNED_REVENUE", "status": "ACTIVE",
  "sourceAccountCode": "2.1.04", "sourceAccountName": "Pendapatan Diterima Dimuka",
  "targetAccountCode": "4.1.02", "targetAccountName": "Pendapatan Jasa Konsultasi",
  "totalAmount": 12000000, "periodAmount": 1000000, "totalPeriods": 12, "completedPeriods": 0,
  "amortizedAmount": 0, "remainingAmount": 12000000, "frequency": "MONTHLY",
  "entries": [
    { "id": "…", "periodNumber": 1, "periodStart": "2026-01-01", "periodEnd": "2026-01-31",
      "amount": 1000000, "status": "PENDING", "journalNumber": null, "postedAt": null }
  ]
}
```

## Cancel / Delete

| Endpoint | Scope + permission | Result |
|----------|--------------------|--------|
| `POST /schedules/{id}/cancel` | `amortization:write`, `AMORTIZATION_EDIT` | Returns the schedule as `CANCELLED`. `409` unless `ACTIVE` |
| `DELETE /schedules/{id}` | `amortization:write`, `AMORTIZATION_EDIT` | `204`. `409` when any entry is posted |

## Entries

All need `amortization:write` and `AMORTIZATION_POST`. An entry that does not belong to the schedule in the path returns `404`.

| Endpoint | Description |
|----------|-------------|
| `POST /schedules/{id}/entries/{entryId}/post` | Create and post the journal; returns the entry with `status: POSTED` and `journalNumber`. `409` unless the entry is PENDING and the schedule ACTIVE |
| `POST /schedules/{id}/entries/{entryId}/skip` | Mark a PENDING entry `SKIPPED` (no journal). `409` otherwise |
| `POST /schedules/{id}/entries/post-all` | Post the PENDING entries whose period ended on or before `until` (default today); `all=true` posts every PENDING entry. Returns the schedule detail |

Posting updates `completedPeriods`, `amortizedAmount` and `remainingAmount` on the schedule.

## Errors

`400` validation, duplicate code, same source and target; `404` unknown schedule, entry or account code; `409` state conflicts; `403` missing scope or permission.
