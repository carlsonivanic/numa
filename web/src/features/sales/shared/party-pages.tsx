import { useMutation, useQuery } from '@tanstack/react-query'
import { PencilSimple, Plus, Users } from '@phosphor-icons/react'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import {
  ConfirmDialog, DataList, EmptyState, ErrorState, Group, KeyValue, Money, PageHeader, SearchField, Section, SkeletonChart,
  SkeletonRows, StatusDot, useDetailParam, type Column,
} from '@/components/kit'
import { InOutBars } from '@/components/kit/charts'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { formatDate, formatRp } from '@/lib/format'
import { useSession } from '@/lib/session'
import type { Aging, ClientOverview, VendorOverview } from '@/lib/types'
import { docColumns, rowKind } from './columns'
import { fetchAll, type PartyType, PURCHASE_TABS, type Row, SALES_TABS, useOpenKey, useRefresh } from './data'
import { docParam, DocPanel } from './doc-detail'
import { PARTY_WORD, partyApi, PartyForm, type PartyRecord } from './party-form'

const CONFIG = {
  client: {
    title: 'Sales',
    tabs: SALES_TABS,
    list: '/sales/customers',
    open: '/api/numa/receivables',
    documents: '/api/numa/sales?group=ALL',
    owed: 'Owes you',
    last: 'Last invoice',
    create: 'CLIENT_CREATE',
    edit: 'CLIENT_EDIT',
    deactivate: 'CLIENT_EDIT',
    newDoc: { label: 'New invoice', url: '/sales?new=invoice&client=', perm: 'INVOICE_CREATE' },
  },
  vendor: {
    title: 'Purchases',
    tabs: PURCHASE_TABS,
    list: '/purchases/vendors',
    open: '/api/numa/payables',
    documents: '/api/numa/bills?group=ALL',
    owed: 'You owe',
    last: 'Last bill',
    create: 'VENDOR_CREATE',
    edit: 'VENDOR_EDIT',
    deactivate: 'VENDOR_DELETE',
    newDoc: { label: 'New bill', url: '/purchases?new=bill&vendor=', perm: 'BILL_CREATE' },
  },
}

interface Listed extends PartyRecord {
  open: number
  overdue: number
  last?: string
}

export function PartyList({ type }: { type: PartyType }) {
  const config = CONFIG[type]
  const word = PARTY_WORD[type]
  const { can } = useSession()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const formOpen = params.get('new') === (type === 'client' ? 'customer' : 'vendor') && can(config.create)
  const formKey = useOpenKey(formOpen)

  const parties = useQuery({ queryKey: [type, 'all'], queryFn: () => fetchAll<PartyRecord>(partyApi(type)) })
  const open = useQuery({ queryKey: [type, 'open'], queryFn: () => api<Aging>(config.open) })
  const last = useQuery({
    queryKey: [type, 'last'],
    queryFn: async () => {
      const dates: Record<string, string> = {}
      for (const row of await fetchAll<Row>(config.documents)) {
        if (rowKind(row) === 'quote') continue
        const id = 'clientId' in row ? row.clientId : row.vendorId
        if (!dates[id] || row.date > dates[id]) dates[id] = row.date
      }
      return dates
    },
  })

  const owing = new Map(open.data?.parties.map((p) => [p.id, p]))
  const needle = search.trim().toLowerCase()
  const rows: Listed[] = (parties.data ?? [])
    .map((p) => ({ ...p, open: owing.get(p.id)?.total ?? 0, overdue: owing.get(p.id)?.overdue ?? 0, last: last.data?.[p.id] }))
    .filter((p) => [p.name, p.code, p.email, p.contactPerson].some((v) => v?.toLowerCase().includes(needle)))
    .sort((a, b) => Number(b.active) - Number(a.active) || b.overdue - a.overdue || b.open - a.open || a.name.localeCompare(b.name))

  const columns: Column<Listed>[] = [
    { key: 'name', header: 'Name', slot: 'title', cell: (r) => <span className="font-medium" title={r.name}>{r.name}</span> },
    {
      key: 'last',
      header: config.last,
      slot: 'subtitle',
      cell: (r) => (
        <span className="num text-muted">
          {!r.active ? 'Inactive' : r.last ? <><span className="md:hidden">{config.last} </span>{formatDate(r.last)}</> : `No ${type === 'client' ? 'invoice' : 'bill'} yet`}
        </span>
      ),
    },
    {
      key: 'overdue',
      header: 'Overdue',
      slot: 'meta',
      align: 'right',
      cell: (r) => (r.overdue > 0 ? <span className="num text-bad">{formatRp(r.overdue)}<span className="md:hidden"> late</span></span> : null),
    },
    { key: 'open', header: config.owed, slot: 'value', align: 'right', cell: (r) => <Money value={r.open} muted={r.open === 0} /> },
  ]

  const close = () =>
    setParams((current) => {
      const next = new URLSearchParams(current)
      next.delete('new')
      return next
    }, { replace: true })
  const startNew = () => setParams({ new: type === 'client' ? 'customer' : 'vendor' }, { replace: true })
  const addButton = can(config.create) && (
    <Button variant="soft" onClick={startNew}>
      <Plus size={16} weight="bold" /> New {word}
    </Button>
  )

  return (
    <>
      <PageHeader title={config.title} tabs={config.tabs} actions={addButton} />
      <SearchField value={search} onChange={setSearch} placeholder={`Search ${word}s`} className="mb-3" />
      <DataList
        label={`${word}s`}
        columns={columns}
        rows={rows}
        loading={parties.isPending}
        error={parties.error?.message ?? open.error?.message}
        onRetry={() => {
          void parties.refetch()
          void open.refetch()
        }}
        rowKey={(r) => r.id}
        onRowClick={(r) => void navigate(`${config.list}/${r.id}`)}
        empty={
          needle ? (
            <EmptyState title="Nothing matches" body="Try another word." />
          ) : (
            <EmptyState icon={Users} title={`No ${word}s yet`} body={`Add a ${word} to start.`} action={addButton} />
          )
        }
      />
      {formKey > 0 && (
        <PartyForm key={formKey} type={type} open={formOpen} onClose={close} onSaved={(saved) => void navigate(`${config.list}/${saved.id}`, { replace: true })} />
      )}
    </>
  )
}

export function PartyPage({ type }: { type: PartyType }) {
  const { id = '' } = useParams()
  const config = CONFIG[type]
  const word = PARTY_WORD[type]
  const { can } = useSession()
  const navigate = useNavigate()
  const refresh = useRefresh()
  const detail = useDetailParam('doc')
  const [editing, setEditing] = useState(false)
  const [asking, setAsking] = useState(false)
  const editKey = useOpenKey(editing)

  // The record endpoint has the contact fields (tax numbers masked for vendors); the overview has the figures.
  const record = useQuery({ queryKey: ['party', type, id], queryFn: () => api<PartyRecord>(`${partyApi(type)}/${id}`) })
  const overview = useQuery({ queryKey: [type, 'overview', id], queryFn: () => api<ClientOverview | VendorOverview>(`/api/numa/${type}s/${id}/overview`) })
  const activate = useMutation({
    mutationFn: () => api(`${partyApi(type)}/${id}/activate`, { method: 'POST' }),
    onSuccess: async () => {
      await refresh()
      toast.success('Activated')
    },
    onError: (e) => toast.error(e.message),
  })

  const party = record.data
  const data = overview.data
  if (record.isError) {
    return (
      <>
        <PageHeader title={config.title} back={config.list} />
        <Group>
          <ErrorState message={record.error.message} onRetry={() => void record.refetch()} />
        </Group>
      </>
    )
  }

  const rows = (data?.documents ?? []) as Row[]
  const facts = party
    ? [
        ['Contact', party.contactPerson],
        ['Email', party.email && <a key="m" className="break-all text-primary" href={`mailto:${party.email}`}>{party.email}</a>],
        ['Phone', party.phone && <a key="p" className="text-primary" href={`tel:${party.phone}`}>{party.phone}</a>],
        ['Address', party.address],
        ['NPWP', party.npwpMasked ?? party.npwp],
        ['NIK', party.nikMasked ?? party.nik],
        ['Bank', [party.bankName, party.bankAccountNumber, party.bankAccountName].filter(Boolean).join(' ')],
        ['Code', party.code],
        ['Notes', party.notes],
      ].filter(([, value]) => value)
    : []

  return (
    <>
      <PageHeader
        title={party?.name ?? '…'}
        back={config.list}
        actions={
          party && (
            <div className="flex flex-wrap gap-2">
              {can(config.newDoc.perm) && party.active && (
                <Button onClick={() => void navigate(`${config.newDoc.url}${id}`)}>
                  <Plus size={16} weight="bold" /> {config.newDoc.label}
                </Button>
              )}
              {can(config.edit) && (
                <Button variant="secondary" onClick={() => setEditing(true)}>
                  <PencilSimple size={16} /> Edit
                </Button>
              )}
              {can('REPORT_VIEW') && (
                <Button asChild variant="secondary">
                  <a href={`/statements/${type}/${encodeURIComponent(party.code)}`} target="_blank" rel="noreferrer">
                    Statement
                  </a>
                </Button>
              )}
            </div>
          )
        }
      />
      {party && !party.active && (
        <p className="mb-3 flex flex-wrap items-center gap-3 px-1">
          <StatusDot>Inactive</StatusDot>
          {can(config.edit) && (
            <Button variant="link" size="sm" className="px-0" disabled={activate.isPending} onClick={() => activate.mutate()}>
              Activate
            </Button>
          )}
        </p>
      )}

      <div className="grid grid-cols-1 items-start gap-x-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          <Section>
            <Group className="p-4 md:p-5">
              {overview.isError ? (
                <ErrorState message={overview.error.message} onRetry={() => void overview.refetch()} />
              ) : !data ? (
                <SkeletonChart height={160} />
              ) : (
                <>
                  <p className="text-caption font-medium text-muted">{config.owed}</p>
                  <Money value={data.open} size="hero" className="block" />
                  {data.overdue > 0 && <p className="text-caption text-bad">{formatRp(data.overdue)} is overdue</p>}
                  <dl className="mt-3 mb-4 flex flex-wrap gap-x-8 gap-y-2">
                    <div>
                      <dt className="text-caption text-muted">Billed in total</dt>
                      <dd className="text-section"><Money value={data.billed} /></dd>
                    </div>
                    <div>
                      <dt className="text-caption text-muted">Paid in total</dt>
                      <dd className="text-section"><Money value={data.paid} /></dd>
                    </div>
                    {data.avgDaysToPay != null && (
                      <div>
                        <dt className="text-caption text-muted">Days to pay, average</dt>
                        <dd className="num text-section">{data.avgDaysToPay}</dd>
                      </div>
                    )}
                  </dl>
                  {data.months.some((m) => m.billed || m.paid) && (
                    <InOutBars names={{ in: 'Billed', out: 'Paid' }} height={160} data={data.months.map((m) => ({ month: m.month, in: m.billed, out: m.paid }))} />
                  )}
                </>
              )}
            </Group>
          </Section>
          <Section title={type === 'client' ? 'Quotes and invoices' : 'Bills'}>
            <DataList
              label={type === 'client' ? 'Quotes and invoices' : 'Bills'}
              columns={docColumns('', true)}
              rows={rows}
              loading={overview.isPending}
              rowKey={(r) => docParam(rowKind(r), r.id)}
              selectedKey={detail.id}
              onRowClick={(r) => detail.open(docParam(rowKind(r), r.id))}
              empty={<EmptyState title={type === 'client' ? 'No quotes or invoices yet' : 'No bills yet'} />}
            />
          </Section>
        </div>
        <Section title="Details">
          <Group className="px-4 py-1">
            {!party ? <SkeletonRows rows={3} /> : <KeyValue items={facts.map(([label, value]) => ({ label: label as string, value }))} />}
          </Group>
          {party?.active && can(config.deactivate) && (
            <Button variant="link" className="mt-1 text-bad" onClick={() => setAsking(true)}>
              Deactivate {word}
            </Button>
          )}
        </Section>
      </div>

      <DocPanel />
      {party && editKey > 0 && (
        <PartyForm key={editKey} type={type} party={party} open={editing} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} />
      )}
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        destructive
        title={`Deactivate this ${word}?`}
        description={`You cannot choose an inactive ${word} on new documents. Old documents stay. You can activate again.`}
        confirmLabel="Deactivate"
        onConfirm={async () => {
          await api(`${partyApi(type)}/${id}/deactivate`, { method: 'POST' })
          await refresh()
          toast.success('Deactivated')
        }}
      />
    </>
  )
}
