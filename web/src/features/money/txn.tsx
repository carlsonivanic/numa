import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowsLeftRight, ArrowUpRight, CaretRight, Copy, Minus, Paperclip, PencilSimple, Trash, XCircle } from '@phosphor-icons/react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Attachments, ConfirmDialog, DetailPanel, ErrorState, Field, FormSheet, KeyValue, ListRow, Money, SkeletonRows, StatusDot } from '@/components/kit'
import { Button } from '@/components/ui/button'
import { fieldStyles, Textarea } from '@/components/ui/input'
import { docParam } from '@/features/sales/shared/doc-detail'
import { useOpenKey, useRefresh } from '@/features/sales/shared/data'
import { api, ApiError } from '@/lib/api'
import { formatDate, formatRp } from '@/lib/format'
import { useSession } from '@/lib/session'
import type { DocumentRef, TransactionDetail, TransactionRow } from '@/lib/types'
import { cn } from '@/lib/utils'
import { JournalForm, MoneyForm, presetOf } from './money-form'

const WAYS = {
  IN: { icon: ArrowDownLeft, word: 'Money in', tone: 'bg-good-soft text-good' },
  OUT: { icon: ArrowUpRight, word: 'Money out', tone: 'bg-subtle text-ink' },
  TRANSFER: { icon: ArrowsLeftRight, word: 'Moved', tone: 'bg-primary-soft text-primary' },
  NONE: { icon: Minus, word: 'No money moved', tone: 'bg-subtle text-muted' },
}

export function WayIcon({ direction }: { direction: TransactionRow['direction'] }) {
  const way = WAYS[direction]
  return (
    <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full', way.tone)}>
      <way.icon size={16} weight="bold" aria-hidden="true" />
      <span className="sr-only">{way.word}</span>
    </span>
  )
}

/** Sign says the direction, not only colour. */
export function TxAmount({ row }: { row: Pick<TransactionRow, 'direction' | 'amount' | 'status'> }) {
  const dead = row.status === 'VOID' && 'text-muted line-through'
  if (row.direction === 'IN') return <Money value={row.amount} signed={!dead} className={cn(dead)} />
  return <Money value={row.direction === 'OUT' ? -row.amount : row.amount} className={cn(dead)} />
}

export function TxStatus({ status }: { status: TransactionRow['status'] }) {
  if (status === 'DRAFT') return <StatusDot tone="warn">Draft</StatusDot>
  if (status === 'VOID') return <StatusDot>Cancelled</StatusDot>
  return null
}

export const where = (r: TransactionRow) =>
  r.direction === 'TRANSFER' ? `${r.accountName} to ${r.categoryName}` : [r.categoryName, r.accountName].filter(Boolean).join(' · ')

/** A transaction as a list row (Home, Activity on phones). */
export function TxRow({ row, selected, onClick }: { row: TransactionRow; selected?: boolean; onClick: () => void }) {
  return (
    <ListRow
      data-row
      selected={selected}
      onClick={onClick}
      leading={<WayIcon direction={row.direction} />}
      title={row.description}
      subtitle={where(row)}
      value={<TxAmount row={row} />}
      meta={
        row.status !== 'POSTED' ? (
          <TxStatus status={row.status} />
        ) : row.hasDocuments ? (
          <Paperclip size={14} aria-label="Has a file" />
        ) : undefined
      }
    />
  )
}

const REASONS = [
  ['INPUT_ERROR', 'It has a mistake'],
  ['DUPLICATE', 'It is recorded twice'],
  ['CANCELLED', 'The deal did not happen'],
  ['OTHER', 'Another reason'],
]

function TxDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { can } = useSession()
  const refresh = useRefresh()
  const [, setParams] = useSearchParams()
  const query = useQuery({ queryKey: ['transaction', id], queryFn: () => api<TransactionDetail>(`/api/numa/transactions/${id}`) })
  const [ask, setAsk] = useState<{ kind: 'delete' } | { kind: 'file'; id: string } | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('INPUT_ERROR')
  const [notes, setNotes] = useState('')
  const [editing, setEditing] = useState<'edit' | 'copy' | null>(null)
  const formKey = useOpenKey(editing !== null)

  const post = useMutation({
    mutationFn: () => api(`/api/transactions/${id}/post`, { method: 'POST' }),
    onSuccess: async () => {
      await refresh()
      toast.success('Saved to books')
    },
    onError: (e) => toast.error(e.message),
  })
  const cancel = useMutation({
    mutationFn: () => api(`/api/transactions/${id}/void`, { method: 'POST', body: { reason, notes: notes.trim() || null } }),
    onSuccess: async () => {
      await refresh()
      setCancelling(false)
      toast.success('Entry cancelled')
    },
  })
  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      for (const file of files) {
        const body = new FormData()
        body.append('file', file)
        await api(`/api/transactions/${id}/documents`, { method: 'POST', body })
      }
    },
    onSettled: refresh,
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'The file did not upload. Try again.'),
  })

  const tx = query.data
  if (query.isPending) return <SkeletonRows rows={5} />
  if (!tx) return <ErrorState message={query.error?.message} onRetry={() => void query.refetch()} />

  const openSource = () =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.delete('tx')
        next.set('doc', docParam(tx.source!.type.startsWith('BILL') ? 'bill' : 'invoice', tx.source!.id))
        return next
      },
      { replace: true, preventScrollReset: true },
    )
  const draft = tx.status === 'DRAFT'
  const attach = tx.status !== 'VOID' && can('TRANSACTION_EDIT', 'TRANSACTION_CREATE')
  const copyable = can('TRANSACTION_CREATE') && !tx.source

  return (
    <div className="pb-2">
      <div className="flex items-center gap-3">
        <WayIcon direction={tx.direction} />
        <span className="text-caption font-medium text-muted">{WAYS[tx.direction].word}</span>
        <TxStatus status={tx.status} />
      </div>
      <Money value={tx.amount} size="hero" className={cn('mt-2 block', tx.status === 'VOID' && 'text-muted line-through')} />
      <p className="mt-1 text-section break-words">{tx.description}</p>

      {tx.void && (
        <p className="mt-3 rounded-md bg-subtle px-3 py-2 text-caption">
          Cancelled on {formatDate(tx.void.at)} by {tx.void.by}. {tx.void.reason}
        </p>
      )}

      {(draft || tx.canVoid || copyable) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {draft && can('TRANSACTION_POST') && (
            <Button className="flex-1" disabled={post.isPending} onClick={() => post.mutate()}>
              {post.isPending ? 'Saving…' : 'Save to books'}
            </Button>
          )}
          {tx.canEdit && (
            <Button variant="secondary" onClick={() => setEditing('edit')}>
              <PencilSimple size={18} /> Edit
            </Button>
          )}
          {copyable && (
            <Button variant="secondary" onClick={() => setEditing('copy')}>
              <Copy size={18} /> Copy as new
            </Button>
          )}
          {draft && !tx.source && can('TRANSACTION_DELETE') && (
            <Button variant="ghost" className="text-bad" onClick={() => setAsk({ kind: 'delete' })}>
              <Trash size={18} /> Delete draft
            </Button>
          )}
          {tx.canVoid && (
            <Button variant="ghost" className="text-bad" onClick={() => setCancelling(true)}>
              <XCircle size={18} /> Cancel entry
            </Button>
          )}
        </div>
      )}

      <KeyValue
        className="mt-4"
        items={[
          { label: 'Date', value: formatDate(tx.date) },
          ...(tx.direction === 'TRANSFER'
            ? [
                { label: 'From', value: tx.accountName },
                { label: 'To', value: tx.categoryName },
              ]
            : [
                ...(tx.direction !== 'NONE' ? [{ label: 'Account', value: tx.accountName }] : []),
                { label: 'Category', value: tx.categoryName },
              ]),
          ...(tx.source
            ? [
                {
                  label: tx.source.type.startsWith('BILL') ? 'Bill' : 'Invoice',
                  value: (
                    <button type="button" onClick={openSource} className="font-medium break-all text-primary">
                      {tx.source.number}
                    </button>
                  ),
                },
              ]
            : []),
          ...(tx.bankMatch ? [{ label: 'Bank', value: <StatusDot tone="good">Matched with the bank</StatusDot> }] : []),
          { label: 'Number', value: <span className="break-all">{tx.number}</span> },
          ...(tx.referenceNumber ? [{ label: 'Reference', value: tx.referenceNumber }] : []),
          { label: 'Recorded by', value: tx.createdBy },
        ]}
      />

      {tx.notes && <p className="mt-3 rounded-md bg-background px-3 py-2 break-words whitespace-pre-line">{tx.notes}</p>}

      {(tx.documents.length > 0 || attach) && (
        <section className="mt-6">
          <h3 className="mb-1 text-section">Attachments</h3>
          <Attachments
            files={tx.documents}
            busy={upload.isPending}
            href={(f: DocumentRef) => `/documents/${f.id}/view`}
            onAdd={attach ? (files) => upload.mutate(files) : undefined}
            onRemove={attach && can('TRANSACTION_EDIT') ? (f) => setAsk({ kind: 'file', id: f.id }) : undefined}
          />
        </section>
      )}

      <details className="group mt-6">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-section [&::-webkit-details-marker]:hidden">
          <CaretRight size={14} weight="bold" className="text-muted transition-transform group-open:rotate-90" />
          Book entry
        </summary>
        <table className="w-full border-t border-line text-caption">
          <thead>
            <tr className="text-muted">
              <th className="py-2 text-left font-medium">Account</th>
              <th className="py-2 pl-2 text-right font-medium">Debit</th>
              <th className="py-2 pl-2 text-right font-medium">Credit</th>
            </tr>
          </thead>
          <tbody>
            {tx.lines.map((line, i) => (
              <tr key={i}>
                <td className="py-1">{line.name}</td>
                <td className="num py-1 pl-2 text-right whitespace-nowrap">{line.debit ? formatRp(line.debit) : ''}</td>
                <td className="num py-1 pl-2 text-right whitespace-nowrap">{line.credit ? formatRp(line.credit) : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>

      {formKey > 0 &&
        (tx.lines.length === 2 && tx.direction !== 'NONE' ? (
          <MoneyForm
            key={formKey}
            open={editing !== null}
            onOpenChange={(o) => !o && setEditing(null)}
            preset={presetOf(tx, editing === 'copy')}
            editId={editing === 'edit' ? tx.id : undefined}
          />
        ) : (
          <JournalForm key={formKey} open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} from={tx} />
        ))}

      <FormSheet
        open={cancelling}
        onOpenChange={setCancelling}
        title="Cancel entry"
        submitLabel="Cancel entry"
        busy={cancel.isPending}
        error={cancel.error?.message}
        onSubmit={() => cancel.mutate()}
      >
        <p className="text-muted">
          {formatRp(tx.amount)} leaves the books. The entry stays in the list as cancelled. You cannot undo this.
        </p>
        <Field label="Reason">
          {(fieldId) => (
            <select id={fieldId} value={reason} onChange={(e) => setReason(e.target.value)} className={fieldStyles}>
              {REASONS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Note" hint="Optional">
          {(fieldId) => <Textarea id={fieldId} value={notes} onChange={(e) => setNotes(e.target.value)} />}
        </Field>
      </FormSheet>

      <ConfirmDialog
        open={ask !== null}
        onOpenChange={(o) => !o && setAsk(null)}
        destructive
        title={ask?.kind === 'file' ? 'Delete this file?' : 'Delete this draft?'}
        description={ask?.kind === 'file' ? 'The file is removed. You cannot get it back.' : 'The draft is removed. It was never in the books.'}
        confirmLabel="Delete"
        cancelLabel="Keep it"
        onConfirm={async () => {
          if (ask?.kind === 'file') await api(`/api/documents/${ask.id}`, { method: 'DELETE' })
          else {
            await api(`/api/transactions/${id}`, { method: 'DELETE' })
            toast.success('Draft deleted')
            onClose()
          }
          await refresh()
        }}
      />
    </div>
  )
}

/** `?tx=<id>` opens a transaction on any page. */
export function TxPanel() {
  const [, setParams] = useSearchParams()
  const close = () =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.delete('tx')
        return next
      },
      { replace: true, preventScrollReset: true },
    )
  return (
    <DetailPanel param="tx" title="Transaction">
      {(id) => <TxDetail key={id} id={id} onClose={close} />}
    </DetailPanel>
  )
}
