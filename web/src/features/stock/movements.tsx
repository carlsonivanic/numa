import { useQuery } from '@tanstack/react-query'
import { ArrowsDownUp, Plus } from '@phosphor-icons/react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import {
  type Column, DataList, DetailPanel, EmptyState, Field, KeyValue, Money, PageHeader, SearchField, StatusDot, useDetailParam,
} from '@/components/kit'
import { Button } from '@/components/ui/button'
import { fieldStyles } from '@/components/ui/input'
import { fetchAll, useOpenKey } from '@/features/sales/shared/data'
import { formatDate, formatRp } from '@/lib/format'
import { useSession } from '@/lib/session'
import { comesIn, formatQty, type Movement, MOVEMENT_WORD, STOCK_TABS, useProducts, useSaveToBooks } from './data'
import { MoreMenu, STOCK_LINKS } from './more-menu'
import { MOVEMENT_KINDS, MovementForm, type MovementKind } from './movement-form'

export default function Movements() {
  const { can } = useSession()
  const detail = useDetailParam('movement')
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [type, setType] = useState('')
  const [drafts, setDrafts] = useState(false)
  const books = useSaveToBooks()
  const products = useProducts()
  // shortcut: loads every movement; move to server paging past a few thousand.
  const moves = useQuery({ queryKey: ['movements', 'all'], queryFn: () => fetchAll<Movement>('/api/inventory/transactions') })

  const asked = params.get('new') as MovementKind | null
  const allowed = MOVEMENT_KINDS.filter((k) => can(k.perm))
  const formOpen = allowed.some((k) => k.value === asked)
  const formKey = useOpenKey(formOpen)
  const start = () => setParams({ new: allowed[0].value }, { replace: true })

  const unit = new Map(products.data?.map((p) => [p.id, p.unit]))
  const signed = (m: Movement) => `${comesIn(m.transactionType) ? '+' : '−'}${formatQty(m.quantity, unit.get(m.productId))}`
  const all = [...(moves.data ?? [])].sort((a, b) => b.transactionDate.localeCompare(a.transactionDate))
  const draftCount = all.filter((m) => m.journalStatus === 'DRAFT').length
  const needle = search.trim().toLowerCase()
  const rows = all.filter(
    (m) =>
      `${m.productName} ${m.referenceNumber ?? ''} ${m.notes ?? ''}`.toLowerCase().includes(needle) &&
      (!type || m.transactionType === type) &&
      (!drafts || m.journalStatus === 'DRAFT'),
  )
  const filterCount = [!!type, drafts].filter(Boolean).length

  const columns: Column<Movement>[] = [
    { key: 'product', header: 'Product', slot: 'title', cell: (m) => <span className="font-medium" title={m.productName}>{m.productName}</span> },
    {
      key: 'what',
      header: 'What happened',
      slot: 'subtitle',
      cell: (m) => (
        <span className="num text-muted">
          {MOVEMENT_WORD[m.transactionType]}
          <span className="md:hidden">, {formatDate(m.transactionDate)}</span>
        </span>
      ),
    },
    { key: 'date', header: 'Date', cell: (m) => <span className="num">{formatDate(m.transactionDate)}</span>, className: '[html[data-panel]_&]:max-2xl:hidden' },
    {
      key: 'books',
      header: 'Books',
      slot: 'meta',
      cell: (m) =>
        m.journalStatus === 'DRAFT' ? (
          <StatusDot tone="warn">Draft</StatusDot>
        ) : m.journalStatus === 'POSTED' ? (
          <StatusDot tone="good" className="max-md:hidden">Saved</StatusDot>
        ) : null,
      className: '[html[data-panel]_&]:hidden',
    },
    { key: 'qty', header: 'Quantity', slot: 'value', align: 'right', cell: (m) => <span className="num">{signed(m)}</span> },
    { key: 'cost', header: 'Cost', align: 'right', cell: (m) => <Money value={m.totalCost} />, className: '[html[data-panel]_&]:max-2xl:hidden' },
  ]

  const addButton = allowed.length > 0 && (
    <Button variant="soft" onClick={start}>
      <Plus size={16} weight="bold" /> Change stock
    </Button>
  )

  return (
    <>
      <PageHeader
        title="Stock"
        tabs={STOCK_TABS}
        actions={
          <>
            <MoreMenu links={STOCK_LINKS} />
            {addButton}
          </>
        }
      />
      {draftCount > 0 && (
        <p className="mb-3 flex flex-wrap items-center gap-x-3 px-1">
          <StatusDot tone="warn">
            {draftCount} {draftCount === 1 ? 'entry is' : 'entries are'} not in the books yet
          </StatusDot>
          <Button variant="link" size="sm" className="px-0" onClick={() => setDrafts(!drafts)}>
            {drafts ? 'Show everything' : 'Show them'}
          </Button>
        </p>
      )}
      <SearchField
        value={search}
        onChange={setSearch}
        placeholder="Search movements"
        className="mb-3"
        filterCount={filterCount}
        onClearFilters={() => {
          setType('')
          setDrafts(false)
        }}
        filters={
          <>
            <Field label="What happened">
              {(id) => (
                <select id={id} value={type} onChange={(e) => setType(e.target.value)} className={fieldStyles}>
                  <option value="">Anything</option>
                  {Object.entries(MOVEMENT_WORD).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <label className="flex min-h-11 items-center gap-2 md:min-h-8">
              <input type="checkbox" checked={drafts} onChange={(e) => setDrafts(e.target.checked)} className="size-4 accent-primary" />
              Drafts only
            </label>
          </>
        }
      />
      <DataList
        label="Movements"
        columns={columns}
        rows={rows}
        loading={moves.isPending}
        error={moves.error?.message}
        onRetry={() => void moves.refetch()}
        rowKey={(m) => m.id}
        selectedKey={detail.id}
        onRowClick={(m) => detail.open(m.id)}
        empty={
          needle || filterCount ? (
            <EmptyState title="Nothing matches" body="Try another word or clear the filters." />
          ) : (
            <EmptyState icon={ArrowsDownUp} title="Nothing has moved yet" body="Record what you buy, sell or count." action={addButton} />
          )
        }
      />
      <DetailPanel param="movement" title="Movement">
        {(id) => {
          const m = all.find((x) => x.id === id)
          if (!m) return <p className="text-muted">{moves.isPending ? 'Loading…' : 'This movement does not exist.'}</p>
          return (
            <>
              <p className="text-caption text-muted">
                {MOVEMENT_WORD[m.transactionType]}, {formatDate(m.transactionDate)}
              </p>
              <p className="num text-stat">{signed(m)}</p>
              <p className="font-medium">{m.productName}</p>
              <KeyValue
                className="mt-3"
                items={[
                  { label: 'Cost of one', value: formatRp(m.unitCost) },
                  { label: 'Total cost', value: formatRp(m.totalCost) },
                  ...(m.unitPrice ? [{ label: 'Sold at', value: formatRp(m.unitPrice) }] : []),
                  { label: 'Stock after this', value: formatQty(m.balanceAfter, unit.get(m.productId)) },
                  ...(m.referenceNumber ? [{ label: 'Reference', value: m.referenceNumber }] : []),
                  ...(m.notes ? [{ label: 'Note', value: m.notes }] : []),
                  ...(m.journalTransactionNumber ? [{ label: 'Book entry', value: m.journalTransactionNumber }] : []),
                ]}
              />
              {m.journalStatus === 'DRAFT' && m.journalTransactionId && (
                <div className="mt-4">
                  <StatusDot tone="warn">Draft, not in the books yet</StatusDot>
                  {books.can && (
                    <Button className="mt-2 w-full" onClick={() => void books.save(m.journalTransactionId!)}>
                      Save to books
                    </Button>
                  )}
                </div>
              )}
            </>
          )
        }}
      </DetailPanel>
      {formKey > 0 && (
        <MovementForm key={formKey} open={formOpen} onClose={() => setParams({}, { replace: true })} initialKind={asked ?? 'in'} />
      )}
    </>
  )
}
