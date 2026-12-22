import { useMutation, useQueries, useQuery } from '@tanstack/react-query'
import { Desktop, Plus } from '@phosphor-icons/react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import {
  type Column, ConfirmDialog, DataList, DetailPanel, EmptyState, Group, Money, PageHeader, SearchField, Section, StatusDot, useDetailParam,
} from '@/components/kit'
import { Button } from '@/components/ui/button'
import { useOpenKey, useRefresh } from '@/features/sales/shared/data'
import { api } from '@/lib/api'
import { formatMonth, formatRp } from '@/lib/format'
import { useSession } from '@/lib/session'
import { type Asset, ASSET_STATUS, type AssetRow, fetchAssets, type LossEntry } from './asset-data'
import { AssetForm } from './asset-form'
import { AssetDetail } from './asset'
import { STOCK_TABS } from './data'
import { MoreMenu, STOCK_LINKS } from './more-menu'

/** Monthly loss of value that waits to be saved. */
function MonthlyLoss() {
  const { can } = useSession()
  const refresh = useRefresh()
  const manage = can('ASSET_DEPRECIATE')
  const pending = useQuery({
    queryKey: ['loss-entries', 'pending'],
    queryFn: () => api<LossEntry[]>('/api/fixed-assets/depreciation?status=PENDING'),
  })
  const [asking, setAsking] = useState(false)
  const [all, setAll] = useState(false)
  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'post' | 'skip' }) =>
      api(`/api/fixed-assets/depreciation/${id}/${action}`, { method: 'POST' }),
    onSuccess: async (_, { action }) => {
      toast.success(action === 'post' ? 'Saved to books' : 'Skipped')
      await refresh()
    },
    onError: (e) => toast.error(e.message),
  })
  const generate = useMutation({
    mutationFn: () => api<LossEntry[]>('/api/fixed-assets/depreciation/generate', { method: 'POST' }),
    onSuccess: async (made) => {
      toast.success(made.length ? `${made.length} ${made.length === 1 ? 'entry waits' : 'entries wait'}` : 'All months up to last month are done')
      await refresh()
    },
    onError: (e) => toast.error(e.message),
  })
  const entries = [...(pending.data ?? [])].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd) || a.assetName.localeCompare(b.assetName))
  if (pending.isError || pending.isPending || (!entries.length && !manage)) return null
  const total = entries.reduce((s, e) => s + e.depreciationAmount, 0)
  const shown = all ? entries : entries.slice(0, 4)

  return (
    <Section
      title="Monthly loss of value"
      action={
        manage && (
          <Button variant="link" size="sm" className="px-0" disabled={generate.isPending} onClick={() => generate.mutate()}>
            {generate.isPending ? 'Checking…' : 'Check for due months'}
          </Button>
        )
      }
    >
      <Group className="px-4 py-1">
        {entries.length === 0 ? (
          <p className="py-3 text-muted">Nothing waits to be saved.</p>
        ) : (
          <>
            <ul className="divide-y divide-line">
              {shown.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-x-3 py-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{e.assetName}</span>
                    <span className="num text-caption text-muted">
                      {formatMonth(e.periodEnd, true)}, {formatRp(e.depreciationAmount)}
                    </span>
                  </span>
                  {manage && (
                    <span className="flex">
                      <Button variant="ghost" size="sm" disabled={act.isPending} onClick={() => act.mutate({ id: e.id, action: 'skip' })}>
                        Skip
                      </Button>
                      <Button variant="link" size="sm" disabled={act.isPending} onClick={() => act.mutate({ id: e.id, action: 'post' })}>
                        Save
                      </Button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-2.5">
              {entries.length > 4 ? (
                <Button variant="link" size="sm" className="px-0" onClick={() => setAll(!all)}>
                  {all ? 'Show less' : `Show all ${entries.length}`}
                </Button>
              ) : (
                <span />
              )}
              {manage && (
                <Button size="sm" onClick={() => setAsking(true)}>
                  Save all to books
                </Button>
              )}
            </div>
          </>
        )}
      </Group>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Save all to the books?"
        description={`Numa saves ${entries.length} entries, ${formatRp(total)} in total.`}
        confirmLabel="Save all"
        onConfirm={async () => {
          const period = entries.at(-1)!.periodEnd.slice(0, 7)
          await api(`/api/fixed-assets/depreciation/post-all?period=${period}`, { method: 'POST' })
          await refresh()
          toast.success('Saved to books')
        }}
      />
    </Section>
  )
}

type Row = AssetRow & { monthly?: number }

export default function Equipment() {
  const { can } = useSession()
  const detail = useDetailParam('asset')
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [gone, setGone] = useState(false)
  const assets = useQuery({ queryKey: ['assets'], queryFn: fetchAssets })
  // shortcut: one request per asset for the monthly loss; add it to the list endpoint past ~100 assets.
  const details = useQueries({
    queries: (assets.data ?? []).map((a) => ({ queryKey: ['asset', a.id], queryFn: () => api<Asset>(`/api/fixed-assets/${a.id}`) })),
  })
  const formOpen = params.get('new') === 'equipment' && can('ASSET_CREATE')
  const formKey = useOpenKey(formOpen)

  const needle = search.trim().toLowerCase()
  const every: Row[] = (assets.data ?? []).map((a, i) => ({ ...a, monthly: details[i]?.data?.monthlyDepreciation }))
  const rows = every.filter(
    (a) => `${a.name} ${a.assetCode} ${a.categoryName}`.toLowerCase().includes(needle) && (gone || a.status !== 'DISPOSED'),
  )
  const owned = every.filter((a) => a.status !== 'DISPOSED')

  const columns: Column<Row>[] = [
    { key: 'name', header: 'Name', slot: 'title', cell: (r) => <span className="font-medium" title={r.name}>{r.name}</span> },
    {
      key: 'status',
      header: 'Status',
      slot: 'subtitle',
      cell: (r) => <StatusDot tone={ASSET_STATUS[r.status][1]}>{ASSET_STATUS[r.status][0]}</StatusDot>,
      className: '[html[data-panel]_&]:hidden',
    },
    { key: 'cost', header: 'Cost', align: 'right', cell: (r) => <Money value={r.purchaseCost} />, className: '[html[data-panel]_&]:max-2xl:hidden' },
    { key: 'value', header: 'Value now', slot: 'value', align: 'right', cell: (r) => <Money value={r.bookValue} /> },
    {
      key: 'monthly',
      header: 'Monthly loss',
      slot: 'meta',
      align: 'right',
      cell: (r) =>
        r.monthly === undefined || r.status !== 'ACTIVE' ? null : (
          <span className="num md:text-ink">
            <span className="md:hidden">−</span>
            {formatRp(r.monthly)}
            <span className="md:hidden"> a month</span>
          </span>
        ),
    },
  ]

  const addButton = can('ASSET_CREATE') && (
    <Button variant="soft" onClick={() => setParams({ new: 'equipment' }, { replace: true })}>
      <Plus size={16} weight="bold" /> New equipment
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
      {owned.length > 0 && (
        <p className="mb-3 px-1 text-muted">
          Cost <Money value={owned.reduce((s, a) => s + a.purchaseCost, 0)} className="font-semibold text-ink" />, value now{' '}
          <Money value={owned.reduce((s, a) => s + a.bookValue, 0)} className="font-semibold text-ink" />
        </p>
      )}
      <MonthlyLoss />
      <SearchField
        value={search}
        onChange={setSearch}
        placeholder="Search equipment"
        className="mb-3"
        filterCount={gone ? 1 : 0}
        onClearFilters={() => setGone(false)}
        filters={
          <label className="flex min-h-11 items-center gap-2 md:min-h-8">
            <input type="checkbox" checked={gone} onChange={(e) => setGone(e.target.checked)} className="size-4 accent-primary" />
            Show sold and removed
          </label>
        }
      />
      <DataList
        label="Equipment"
        columns={columns}
        rows={rows}
        loading={assets.isPending}
        error={assets.error?.message}
        onRetry={() => void assets.refetch()}
        rowKey={(r) => r.id}
        selectedKey={detail.id}
        onRowClick={(r) => detail.open(r.id)}
        empty={
          needle ? (
            <EmptyState title="Nothing matches" body="Try another word." />
          ) : (
            <EmptyState icon={Desktop} title="No equipment yet" body="Add computers, machines and furniture that you use for years." action={addButton} />
          )
        }
      />
      <DetailPanel param="asset" title="Equipment">
        {(id) => <AssetDetail key={id} id={id} onDeleted={detail.close} />}
      </DetailPanel>
      {formKey > 0 && (
        <AssetForm
          key={formKey}
          open={formOpen}
          onClose={() => setParams({}, { replace: true })}
          onSaved={(a) => setParams({ asset: a.id }, { replace: true })}
        />
      )}
    </>
  )
}
