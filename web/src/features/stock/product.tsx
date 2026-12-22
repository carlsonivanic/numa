import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog, ErrorState, KeyValue, Money, SkeletonRows, StatusDot } from '@/components/kit'
import { Button } from '@/components/ui/button'
import { useOpenKey, useRefresh } from '@/features/sales/shared/data'
import { api } from '@/lib/api'
import { formatDate, formatRp } from '@/lib/format'
import { useSession } from '@/lib/session'
import type { Page } from '@/lib/types'
import { comesIn, formatQty, type Layer, type Movement, MOVEMENT_WORD, type Product, useBalances, useSaveToBooks } from './data'
import { MOVEMENT_KINDS, MovementForm, type MovementKind } from './movement-form'
import { ProductForm } from './product-form'

export function ProductDetail({ id, onDeleted }: { id: string; onDeleted: () => void }) {
  const { can } = useSession()
  const refresh = useRefresh()
  const books = useSaveToBooks()
  const product = useQuery({ queryKey: ['product', id], queryFn: () => api<Product>(`/api/products/${id}`) })
  const balances = useBalances()
  const layers = useQuery({ queryKey: ['layers', id], queryFn: () => api<Layer[]>(`/api/inventory/products/${id}/fifo-layers`) })
  const moves = useQuery({
    queryKey: ['movements', 'product', id],
    queryFn: () => api<Page<Movement> & { totalElements: number }>(`/api/inventory/transactions?productId=${id}&size=50`),
  })
  const [moving, setMoving] = useState<MovementKind | null>(null)
  const [last, setLast] = useState<MovementKind>('in')
  const [editing, setEditing] = useState(false)
  const [asking, setAsking] = useState<'delete' | 'deactivate' | null>(null)
  const moveKey = useOpenKey(moving !== null)
  const editKey = useOpenKey(editing)

  const activate = useMutation({
    mutationFn: () => api(`/api/products/${id}/activate`, { method: 'POST' }),
    onSuccess: async () => {
      await refresh()
      toast.success('Activated')
    },
    onError: (e) => toast.error(e.message),
  })

  if (product.isError) return <ErrorState message={product.error.message} onRetry={() => void product.refetch()} />
  const p = product.data
  if (!p || balances.isPending) return <SkeletonRows rows={5} />
  const balance = balances.data?.find((b) => b.productId === id)
  const items = moves.data?.items ?? []
  const open = (layers.data ?? []).filter((l) => !l.fullyConsumed && l.remainingQuantity > 0)
  const kinds = p.active && p.trackInventory ? MOVEMENT_KINDS.filter((k) => can(k.perm)) : []

  return (
    <>
      <p className="text-caption text-muted">{p.name}</p>
      {p.trackInventory ? (
        <>
          <p className="num text-stat">{formatQty(balance?.quantity ?? 0, p.unit)}</p>
          <p className="text-muted">
            Worth <Money value={balance?.totalValue ?? 0} />
          </p>
        </>
      ) : (
        <p className="text-muted">No stock is counted for this product.</p>
      )}
      <div className="mt-1 flex flex-wrap gap-x-3">
        {!p.active && <StatusDot>Inactive</StatusDot>}
        {balance?.belowMinimum && <StatusDot tone="warn">Low stock</StatusDot>}
      </div>
      {kinds.length > 0 && (
        <div className="mt-3 grid auto-cols-fr grid-flow-col gap-2">
          {kinds.map((k) => (
            <Button
              key={k.value}
              variant="soft"
              className="px-2"
              onClick={() => {
                setLast(k.value)
                setMoving(k.value)
              }}
            >
              {k.label}
            </Button>
          ))}
        </div>
      )}

      <KeyValue
        className="mt-4"
        items={[
          { label: 'Average cost', value: formatRp(balance?.averageCost ?? 0) },
          { label: 'Selling price', value: p.sellingPrice == null ? 'Not set' : formatRp(p.sellingPrice) },
          { label: 'Category', value: p.categoryName ?? 'None' },
          { label: 'Warn below', value: formatQty(p.minimumStock, p.unit) },
          { label: 'Code', value: p.code },
          ...(p.description ? [{ label: 'Description', value: p.description }] : []),
        ]}
      />

      {open.length > 0 && (
        <section className="mt-5">
          <h3 className="mb-1 text-section">What you have now</h3>
          <ul className="divide-y divide-line">
            {open.map((l) => (
              <li key={l.id} className="num py-2.5">
                {formatQty(l.remainingQuantity, p.unit)} bought at {formatRp(l.unitCost)}
                <span className="block text-caption text-muted">{formatDate(l.layerDate)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-5">
        <h3 className="mb-1 text-section">Movements</h3>
        {moves.isError && <ErrorState message={moves.error.message} onRetry={() => void moves.refetch()} />}
        {moves.isPending && <SkeletonRows rows={3} />}
        {moves.data && items.length === 0 && <p className="py-2 text-muted">Nothing has moved yet.</p>}
        <ul className="divide-y divide-line">
          {items.map((m) => (
            <li key={m.id} className="py-2.5">
              <div className="flex justify-between gap-3">
                <span>
                  {MOVEMENT_WORD[m.transactionType]}
                  <span className="block text-caption text-muted">{formatDate(m.transactionDate)}</span>
                </span>
                <span className="num text-right">
                  {comesIn(m.transactionType) ? '+' : '−'}
                  {formatQty(m.quantity, p.unit)}
                  <span className="block text-caption text-muted">{formatRp(m.totalCost)}</span>
                </span>
              </div>
              {m.journalStatus === 'DRAFT' && m.journalTransactionId && (
                <div className="mt-1 flex items-center justify-between gap-3">
                  <StatusDot tone="warn">Draft, not in the books yet</StatusDot>
                  {books.can && (
                    <Button variant="link" size="sm" className="px-0" onClick={() => void books.save(m.journalTransactionId!)}>
                      Save to books
                    </Button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
        {moves.data && moves.data.totalElements > items.length && (
          <Button asChild variant="link" className="px-0">
            <a href={`/inventory/stock/${id}`}>See all {moves.data.totalElements}</a>
          </Button>
        )}
      </section>

      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        {can('PRODUCT_EDIT') && (
          <>
            <Button variant="secondary" onClick={() => setEditing(true)}>
              Edit
            </Button>
            {p.active ? (
              <Button variant="ghost" onClick={() => setAsking('deactivate')}>
                Deactivate
              </Button>
            ) : (
              <Button variant="ghost" disabled={activate.isPending} onClick={() => activate.mutate()}>
                Activate
              </Button>
            )}
          </>
        )}
        {can('PRODUCT_DELETE') && moves.data && moves.data.totalElements === 0 && (
          <Button variant="ghost" className="text-bad" onClick={() => setAsking('delete')}>
            Delete
          </Button>
        )}
      </div>

      {moveKey > 0 && <MovementForm key={`m${moveKey}`} open={moving !== null} onClose={() => setMoving(null)} initialKind={moving ?? last} initialProductId={id} />}
      {editKey > 0 && <ProductForm key={`e${editKey}`} open={editing} onClose={() => setEditing(false)} product={p} onSaved={() => setEditing(false)} />}
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(o) => !o && setAsking(null)}
        destructive
        title={asking === 'delete' ? 'Delete this product?' : 'Deactivate this product?'}
        description={
          asking === 'delete'
            ? 'The product is removed for good. This is only possible when it was never used.'
            : 'You cannot choose an inactive product on new documents. Its history stays. You can activate it again.'
        }
        confirmLabel={asking === 'delete' ? 'Delete' : 'Deactivate'}
        onConfirm={async () => {
          if (asking === 'delete') {
            await api(`/api/numa/products/${id}`, { method: 'DELETE' })
            onDeleted()
          } else await api(`/api/products/${id}/deactivate`, { method: 'POST' })
          await refresh()
          toast.success(asking === 'delete' ? 'Deleted' : 'Deactivated')
        }}
      />
    </>
  )
}
