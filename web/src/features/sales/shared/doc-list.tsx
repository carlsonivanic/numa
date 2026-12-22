import { useQuery } from '@tanstack/react-query'
import { Plus } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { DataList, DateField, EmptyState, Field, Group, Money, PageHeader, PickerField, SearchField, usePagedList, useDetailParam } from '@/components/kit'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { formatDate, formatRp, formatShort } from '@/lib/format'
import { useSession } from '@/lib/session'
import type { Page } from '@/lib/types'
import { cn, useIsMobile } from '@/lib/utils'
import { docColumns, rowKind } from './columns'
import { type DocKind, PURCHASE_TABS, type Row, SALES_TABS, type Side, today, useOpenKey } from './data'
import { docParam, DocPanel } from './doc-detail'
import { DocForm } from './doc-form'
import { partyApi, type PartyRecord } from './party-form'

interface Meta {
  counts: Record<string, number>
  totals: { open: number; overdue: number; paidThisMonth: number }
}

const CONFIG = {
  sales: {
    title: 'Sales',
    tabs: SALES_TABS,
    api: '/api/numa/sales',
    party: 'Customer',
    partyType: 'client' as const,
    partyParam: 'customer',
    search: 'Search quotes and invoices',
    groups: [['ALL', 'Everything'], ['QUOTES', 'Quotes'], ['TO_PAY', 'Open'], ['OVERDUE', 'Overdue'], ['PAID', 'Paid'], ['DRAFTS', 'Drafts']],
    create: 'INVOICE_CREATE',
    button: 'New invoice',
    empty: ['No quotes or invoices yet', 'Send your customer a quote or an invoice and follow it until it is paid.'],
  },
  purchases: {
    title: 'Purchases',
    tabs: PURCHASE_TABS,
    api: '/api/numa/bills',
    party: 'Vendor',
    partyType: 'vendor' as const,
    partyParam: 'vendor',
    search: 'Search bills',
    groups: [['ALL', 'Everything'], ['TO_PAY', 'To pay'], ['OVERDUE', 'Overdue'], ['PAID', 'Paid'], ['DRAFTS', 'Drafts']],
    create: 'BILL_CREATE',
    button: 'New bill',
    empty: ['No bills yet', 'Add the bills you get, so you know what to pay and when.'],
  },
}

function Figures({ side, meta, selected, onSelect }: { side: Side; meta?: Meta; selected: string; onSelect: (group: string) => void }) {
  const mobile = useIsMobile()
  const figures = [
    { group: 'TO_PAY', label: side === 'sales' ? 'Open' : 'To pay', value: meta?.totals.open },
    { group: 'OVERDUE', label: 'Overdue', value: meta?.totals.overdue },
    { group: side === 'sales' ? 'PAID_MONTH' : 'PAID', label: 'Paid this month', value: meta?.totals.paidThisMonth },
  ]
  return (
    <Group className="mb-4 grid grid-cols-3 divide-x divide-line">
      {figures.map((f) => (
        <button
          key={f.group}
          type="button"
          aria-pressed={selected === f.group}
          onClick={() => onSelect(selected === f.group ? 'ALL' : f.group)}
          className={cn('press-row min-w-0 px-3 py-3 text-left first:rounded-l-lg last:rounded-r-lg md:px-5 md:py-4', selected === f.group && 'bg-primary-soft')}
        >
          <span className="block truncate text-caption text-muted">{f.label}</span>
          {f.value === undefined ? (
            <span className="skeleton mt-1 block h-6 w-3/4" />
          ) : (
            <span className={cn('num block truncate text-section md:text-stat', f.group === 'OVERDUE' && f.value > 0 && 'text-bad')} title={formatRp(f.value)}>
              {mobile ? `Rp ${formatShort(f.value)}` : <Money value={f.value} />}
            </span>
          )}
        </button>
      ))}
    </Group>
  )
}

export function DocList({ side }: { side: Side }) {
  const config = CONFIG[side]
  const { can } = useSession()
  const [params, setParams] = useSearchParams()
  const detail = useDetailParam('doc')

  const patch = (changes: Record<string, string | null>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value)
          else next.delete(key)
        }
        return next
      },
      { replace: true, preventScrollReset: true },
    )

  const group = params.get('group') ?? 'ALL'
  const partyId = params.get(config.partyParam)
  const from = params.get('from') ?? ''
  const to = params.get('to') ?? ''

  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), 250)
    return () => clearTimeout(timer)
  }, [search])

  // "Paid this month" is the paid group with a payment since the 1st, so the list adds up to the figure.
  const paidMonth = group === 'PAID_MONTH'
  const query = new URLSearchParams({ group: paidMonth ? 'PAID' : group })
  if (q) query.set('q', q)
  if (partyId) query.set(side === 'sales' ? 'clientId' : 'vendorId', partyId)
  if (from) query.set('from', from)
  if (to) query.set('to', to)
  const metaUrl = `${config.api}?${query}`
  const url = paidMonth ? `${metaUrl}&paidFrom=${today().slice(0, 8)}01&paidTo=${today()}` : metaUrl
  const list = usePagedList<Row>([side, url], url)
  const meta = useQuery({ queryKey: [side, 'meta', metaUrl], queryFn: () => api<Page<Row> & Meta>(`${metaUrl}&size=1`), placeholderData: (p) => p })

  const party = useQuery({
    queryKey: ['party', config.partyType, partyId],
    queryFn: () => api<PartyRecord>(`${partyApi(config.partyType)}/${partyId}`),
    enabled: !!partyId,
  })

  const creating = params.get('new')
  const formOpen = can(config.create) && (side === 'sales' ? creating === 'quote' || creating === 'invoice' : creating === 'bill')
  const formKey = useOpenKey(formOpen)
  const startNew = () => patch({ new: side === 'sales' ? 'invoice' : 'bill', doc: null })

  const filtered = group !== 'ALL' || !!partyId || !!from || !!to
  const clear = () => patch({ group: null, [config.partyParam]: null, from: null, to: null })
  const shown = [
    paidMonth ? 'Paid this month' : group !== 'ALL' ? config.groups.find(([g]) => g === group)?.[1] : '',
    party.data?.name,
    from && `from ${formatDate(from)}`,
    to && `to ${formatDate(to)}`,
  ].filter(Boolean)

  return (
    <>
      <PageHeader
        title={config.title}
        tabs={config.tabs}
        actions={
          can(config.create) && (
            <Button variant="soft" onClick={startNew}>
              <Plus size={16} weight="bold" /> {config.button}
            </Button>
          )
        }
      />
      <Figures side={side} meta={meta.data} selected={group} onSelect={(g) => patch({ group: g === 'ALL' ? null : g })} />
      <SearchField
        value={search}
        onChange={setSearch}
        placeholder={config.search}
        className="mb-3"
        filterCount={[group !== 'ALL', !!partyId, !!from || !!to].filter(Boolean).length}
        onClearFilters={clear}
        filters={
          <>
            <fieldset>
              <legend className="mb-1 text-caption font-medium text-muted">Show</legend>
              <div className="grid grid-cols-2 gap-x-3">
                {config.groups.map(([value, label]) => (
                  <label key={value} className="flex min-h-11 items-center gap-2 md:min-h-8">
                    <input type="radio" name="group" className="size-4 accent-primary" checked={group === value} onChange={() => patch({ group: value === 'ALL' ? null : value })} />
                    <span className="flex-1">{label}</span>
                    {meta.data && <span className="num text-caption text-muted">{meta.data.counts[value]}</span>}
                  </label>
                ))}
              </div>
            </fieldset>
            <Field label={config.party}>
              {(id) => (
                <PickerField
                  id={id}
                  title={config.party}
                  placeholder="Any"
                  queryKey={[config.partyType, 'filter']}
                  value={partyId ? { id: partyId, label: party.data?.name ?? '…' } : null}
                  onChange={(o) => patch({ [config.partyParam]: o.id })}
                  load={async (text) =>
                    (await api<{ items: PartyRecord[] }>(`${partyApi(config.partyType)}?size=30&search=${encodeURIComponent(text)}`)).items.map((p) => ({ id: p.id, label: p.name }))
                  }
                />
              )}
            </Field>
            <div className="flex flex-col gap-3">
              <Field label="From">{(id) => <DateField id={id} value={from} onChange={(v) => patch({ from: v })} />}</Field>
              <Field label="To">{(id) => <DateField id={id} value={to} onChange={(v) => patch({ to: v })} />}</Field>
            </div>
          </>
        }
      />
      {filtered && (
        <p className="mb-2 flex items-center gap-2 px-1 text-caption text-muted">
          <span className="min-w-0 truncate">Showing: {shown.join(', ')}</span>
          <Button variant="link" size="sm" className="shrink-0 px-1" onClick={clear}>
            Show everything
          </Button>
        </p>
      )}
      <DataList
        label={side === 'sales' ? 'Quotes and invoices' : 'Bills'}
        {...list}
        columns={docColumns(config.party)}
        rowKey={(r) => docParam(rowKind(r), r.id)}
        selectedKey={detail.id}
        onRowClick={(r) => detail.open(docParam(rowKind(r), r.id))}
        empty={
          filtered || q ? (
            <EmptyState
              title="Nothing matches"
              body="Try another word or show everything."
              action={
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSearch('')
                    clear()
                  }}
                >
                  Show everything
                </Button>
              }
            />
          ) : (
            <EmptyState title={config.empty[0]} body={config.empty[1]} action={can(config.create) && <Button onClick={startNew}>{config.button}</Button>} />
          )
        }
      />
      <DocPanel />
      {formKey > 0 && (
        <DocForm
          key={formKey}
          open={formOpen}
          side={side}
          initialKind={creating as DocKind}
          initialPartyId={params.get(side === 'sales' ? 'client' : 'vendor') ?? undefined}
          onClose={() => patch({ new: null, client: null, ...(side === 'purchases' ? { vendor: null } : {}) })}
          onSaved={(kind, id) => patch({ new: null, client: null, ...(side === 'purchases' ? { vendor: null } : {}), doc: docParam(kind, id) })}
        />
      )}
    </>
  )
}
