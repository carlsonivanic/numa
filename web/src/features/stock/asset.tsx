import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog, ErrorState, KeyValue, Money, SkeletonRows, StatusDot } from '@/components/kit'
import { BalanceArea } from '@/components/kit/charts'
import { Button } from '@/components/ui/button'
import { today, useOpenKey, useRefresh } from '@/features/sales/shared/data'
import { api } from '@/lib/api'
import { formatDate, formatMonth, formatRp } from '@/lib/format'
import { useSession } from '@/lib/session'
import type { TransactionPage } from '@/lib/types'
import { type Asset, ASSET_STATUS, CONDITION, type LossEntry, METHOD } from './asset-data'
import { AssetForm } from './asset-form'
import { useSaveToBooks } from './data'
import { DisposeForm } from './dispose-form'

interface Disposal {
  id: string
  assetId: string
  date: string
  transactionId: string | null
  status: string
}

export function AssetDetail({ id, onDeleted }: { id: string; onDeleted: () => void }) {
  const { can } = useSession()
  const refresh = useRefresh()
  const books = useSaveToBooks()
  const query = useQuery({ queryKey: ['asset', id], queryFn: () => api<Asset>(`/api/fixed-assets/${id}`) })
  const entries = useQuery({ queryKey: ['loss-entries'], queryFn: () => api<LossEntry[]>('/api/fixed-assets/depreciation') })
  const year = Number(today().slice(0, 4))
  const disposals = useQuery({
    queryKey: ['disposals', year],
    // A draft can be dated last year.
    queryFn: async () =>
      (await Promise.all([year - 1, year].map((y) => api<Disposal[]>(`/api/fixed-assets/disposals?year=${y}&status=DRAFT`)))).flat(),
  })
  // The asset record does not name the draft that Numa made for the purchase, so find it by its text.
  const bought = query.data && `Pembelian ${query.data.assetCode} - `
  const found = useQuery({
    queryKey: ['acquisition', bought],
    queryFn: () => api<TransactionPage>(`/api/numa/transactions?q=${encodeURIComponent(bought!)}`),
    enabled: !!bought && can('TRANSACTION_VIEW'),
  })
  const acquisition = found.data?.items.find((t) => t.status !== 'VOID')
  const [editing, setEditing] = useState(false)
  const [disposing, setDisposing] = useState(false)
  const [asking, setAsking] = useState<'delete' | 'cancel' | null>(null)
  const editKey = useOpenKey(editing)
  const disposeKey = useOpenKey(disposing)

  if (query.isError) return <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
  const a = query.data
  if (!a) return <SkeletonRows rows={5} />
  const history = (entries.data ?? []).filter((e) => e.assetId === id).sort((x, y) => y.periodEnd.localeCompare(x.periodEnd))
  const points = [
    { date: a.purchaseDate, balance: a.purchaseCost },
    ...history
      .filter((e) => e.status === 'POSTED')
      .reverse()
      .map((e) => ({ date: e.periodEnd, balance: e.bookValue })),
  ]
  const draft = disposals.data?.find((d) => d.assetId === id)
  const [word, tone] = ASSET_STATUS[a.status]
  const acquisitionDraft = acquisition?.status === 'DRAFT'
  const recorded = !!a.purchaseTransactionId || (!!acquisition && !acquisitionDraft)

  return (
    <>
      <p className="text-caption text-muted">{a.categoryName}</p>
      <p className="font-medium">{a.name}</p>
      <StatusDot tone={tone}>{word}</StatusDot>

      {acquisitionDraft && (
        <div className="mt-3 rounded-md bg-warn-soft px-3 py-2.5">
          <p>The purchase is a draft. It is not in the books yet.</p>
          {books.can && (
            <Button size="sm" className="mt-2" onClick={() => void books.save(acquisition.id)}>
              Save to books
            </Button>
          )}
        </div>
      )}
      {draft && (
        <div className="mt-3 rounded-md bg-warn-soft px-3 py-2.5">
          <p>Removal on {formatDate(draft.date)} is a draft. The equipment stays until you save it to the books.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {books.can && draft.transactionId && (
              <Button size="sm" onClick={() => void books.save(draft.transactionId!)}>
                Save to books
              </Button>
            )}
            {can('ASSET_DISPOSE') && (
              <Button size="sm" variant="secondary" onClick={() => setAsking('cancel')}>
                Cancel removal
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="mt-4">
        {points.length > 1 ? (
          <BalanceArea title="Value in the books" data={points} height={140} />
        ) : (
          <>
            <p className="text-caption text-muted">Value in the books</p>
            <Money value={a.bookValue} size="stat" />
          </>
        )}
      </div>

      <KeyValue
        className="mt-4"
        items={[
          { label: 'Cost', value: formatRp(a.purchaseCost) },
          { label: 'Loses each month', value: formatRp(a.monthlyDepreciation) },
          { label: 'Lost so far', value: formatRp(a.accumulatedDepreciation) },
          { label: 'Bought', value: formatDate(a.purchaseDate) },
          { label: 'Method', value: `${METHOD[a.depreciationMethod]}, ${a.usefulLifeMonths} months` },
          ...(
            [
              ['Who has it', a.custodian],
              ['Where', a.location],
              ['Condition', a.condition && CONDITION[a.condition]],
              ['Last check', a.lastVerifiedDate && formatDate(a.lastVerifiedDate)],
              ['Brand', [a.brand, a.model].filter(Boolean).join(' ')],
              ['Serial number', a.serialNumber],
              ['Bought from', a.supplier],
              ['Removed', a.disposalDate && formatDate(a.disposalDate)],
              ['Notes', a.notes],
              ['Code', a.assetCode],
            ] as const
          )
            .filter(([, v]) => v)
            .map(([label, value]) => ({ label, value })),
        ]}
      />
      <p className="flex flex-wrap gap-x-4">
        <Button asChild variant="link" className="px-0">
          <a href={a.hasPhoto ? `/assets/${id}/photo` : `/assets/${id}`}>{a.hasPhoto ? 'See the photo' : 'Add a photo'}</a>
        </Button>
        <Button asChild variant="link" className="px-0">
          <a href={`/assets/${id}`}>Full page</a>
        </Button>
      </p>

      {history.length > 0 && (
        <section className="mt-3">
          <h3 className="mb-1 text-section">History</h3>
          <ul className="divide-y divide-line">
            {history.slice(0, 12).map((e) => (
              <li key={e.id} className="flex justify-between gap-3 py-2">
                <span>
                  {formatMonth(e.periodEnd, true)}
                  <span className="block text-caption text-muted">
                    {e.status === 'PENDING' ? 'Waiting' : e.status === 'SKIPPED' ? 'Skipped' : 'In the books'}
                  </span>
                </span>
                <span className="num text-right">
                  −{formatRp(e.depreciationAmount)}
                  <span className="block text-caption text-muted">left {formatRp(e.bookValue)}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {a.status !== 'DISPOSED' && !draft && (
        <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-3">
          {can('ASSET_EDIT') && (
            <Button variant="secondary" onClick={() => setEditing(true)}>
              Edit
            </Button>
          )}
          {can('ASSET_DISPOSE') && !acquisitionDraft && (
            <Button variant="secondary" onClick={() => setDisposing(true)}>
              Sell or remove
            </Button>
          )}
          {can('ASSET_DELETE') && history.length === 0 && !recorded && (
            <Button variant="ghost" className="text-bad" onClick={() => setAsking('delete')}>
              Delete
            </Button>
          )}
        </div>
      )}

      {editKey > 0 && <AssetForm key={`e${editKey}`} open={editing} onClose={() => setEditing(false)} asset={a} onSaved={() => setEditing(false)} />}
      {disposeKey > 0 && <DisposeForm key={`d${disposeKey}`} open={disposing} onClose={() => setDisposing(false)} asset={a} />}
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(o) => !o && setAsking(null)}
        destructive
        title={asking === 'delete' ? 'Delete this equipment?' : 'Cancel the removal?'}
        description={asking === 'delete' ? 'The record and its draft book entry are removed for good.' : 'Numa removes the draft. The equipment stays.'}
        confirmLabel={asking === 'delete' ? 'Delete' : 'Cancel removal'}
        cancelLabel="Keep"
        onConfirm={async () => {
          if (asking === 'delete') {
            await api(`/api/fixed-assets/${id}`, { method: 'DELETE' })
            onDeleted()
            toast.success('Deleted')
          } else {
            await api(`/api/fixed-assets/disposals/${draft!.id}/cancel`, { method: 'POST' })
            toast.success('Removal cancelled')
          }
          await refresh()
        }}
      />
    </>
  )
}
