import { type Column, Money, StatusDot } from '@/components/kit'
import { formatDate, formatRp } from '@/lib/format'
import type { BillRow, SalesRow } from '@/lib/types'
import { dueText, KIND_WORD, type Row, stageInfo } from './data'

export const rowKind = (row: Row) => ('kind' in row ? (row.kind === 'QUOTE' ? 'quote' : 'invoice') : 'bill')
const party = (row: Row) => ('clientName' in row ? (row as SalesRow).clientName : (row as BillRow).vendorName)

function dateLine(row: Row) {
  if ('validUntil' in row && row.validUntil) return `Valid until ${formatDate(row.validUntil)}`
  if (!row.due) return ''
  return row.stage === 'PAID' || row.stage === 'CANCELLED' ? formatDate(row.due) : dueText(row.due, row.stage)
}

/** Columns of quotes, invoices and bills. `hideParty` on a customer or vendor page. */
export function docColumns(partyHeader: string, hideParty = false): Column<Row>[] {
  const number = (row: Row) => (
    <span className="num">
      <span className="text-muted">{KIND_WORD[rowKind(row)]} </span>
      {row.number}
    </span>
  )
  const columns: Column<Row>[] = [
    { key: 'party', header: partyHeader, slot: 'title', cell: (r) => <span className="font-medium" title={party(r)}>{party(r)}</span> },
    { key: 'number', header: 'Number', slot: 'subtitle', cell: number, className: 'max-w-52 truncate' },
    { key: 'date', header: 'Date', cell: (r) => <span className="num">{formatDate(r.date)}</span>, className: 'max-lg:hidden [html[data-panel]_&]:hidden' },
    { key: 'due', header: 'Due', cell: (r) => <span className="num text-muted">{dateLine(r)}</span>, className: '[html[data-panel]_&]:max-2xl:hidden' },
    {
      key: 'status',
      header: 'Status',
      slot: 'meta',
      cell: (r) => {
        const s = stageInfo(r.stage, 'linkedInvoiceNumber' in r && r.kind === 'QUOTE' ? r.linkedInvoiceNumber : undefined)
        return <StatusDot tone={s.tone}>{s.word}</StatusDot>
      },
    },
    {
      key: 'total',
      header: 'Amount',
      slot: 'value',
      align: 'right',
      cell: (r) => (
        <>
          <Money value={r.total} />
          {r.balance > 0 && r.balance < r.total && <span className="block text-caption text-muted max-md:hidden">{formatRp(r.balance)} open</span>}
        </>
      ),
    },
  ]
  if (!hideParty) return columns
  // Without the name, the number leads the row.
  return columns
    .filter((c) => c.key !== 'party' && c.key !== 'date') // the column is narrow there
    .map((c) => (c.key === 'number' ? { ...c, slot: 'title' as const, className: 'max-w-none' } : c.key === 'due' ? { ...c, slot: 'subtitle' as const } : c))
}
