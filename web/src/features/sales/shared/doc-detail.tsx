import { useMutation, useQueries } from '@tanstack/react-query'
import { ArrowSquareOut, CaretRight, Copy, DotsThree, PencilSimple, Printer, ShareNetwork, Trash, X, XCircle } from '@phosphor-icons/react'
import { type ReactNode, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import {
  Attachments, ConfirmDialog, DetailPanel, ErrorState, Field, FormSheet, KeyValue, Money, PageHeader, SkeletonRows,
  StatusDot, Stepper, Group,
} from '@/components/kit'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Textarea } from '@/components/ui/input'
import { api, ApiError } from '@/lib/api'
import { formatDate, formatRp, plainRp } from '@/lib/format'
import { useSession } from '@/lib/session'
import type { DocumentRef, TransactionDetail } from '@/lib/types'
import { useIsMobile } from '@/lib/utils'
import { type Doc, docApi, type DocKind, docPath, dueText, KIND_WORD, stageInfo, useDoc, useLinked, useOpenKey, useRefresh } from './data'
import { DocForm } from './doc-form'
import { PaymentSheet } from './payment-sheet'

type Action = 'SEND' | 'ACCEPT' | 'CONVERT' | 'RECORD_PAYMENT' | 'APPROVE' | 'DUPLICATE'
const LABEL: Record<Action, string> = {
  SEND: 'Mark as sent',
  ACCEPT: 'Accepted',
  CONVERT: 'Make invoice',
  RECORD_PAYMENT: 'Record payment',
  APPROVE: 'Save to books',
  DUPLICATE: 'Copy to a new quote',
}
/** The first action the server allows is the next step. */
const NEXT: Action[] = ['RECORD_PAYMENT', 'APPROVE', 'SEND', 'ACCEPT', 'CONVERT']

function nextAction(doc: Doc): Action | undefined {
  // An accepted quote goes to the invoice, not back to "accept".
  const found = NEXT.find((a) => doc.actions.includes(a))
  return found ?? (doc.stage === 'QUOTE_REJECTED' && doc.actions.includes('DUPLICATE') ? 'DUPLICATE' : undefined)
}

function steps(doc: Doc): { steps: string[]; current: number } | null {
  if (doc.stage === 'CANCELLED' || doc.stage === 'QUOTE_REJECTED') return null
  if (doc.kind === 'bill') {
    const current = doc.stage === 'DRAFT' ? 0 : doc.stage === 'PAID' ? 3 : 1
    return { steps: ['Draft', 'To pay', 'Paid'], current }
  }
  if (doc.kind === 'quote') {
    const current = doc.linkedInvoiceNumber ? 2 : doc.stage === 'QUOTE_ACCEPTED' ? 1 : 0
    return { steps: ['Quote', 'Accepted', 'Invoice', 'Paid'], current }
  }
  const all = doc.linkedQuoteNumber ? ['Quote', 'Accepted', 'Invoice', 'Paid'] : ['Invoice', 'Paid']
  return { steps: all, current: doc.stage === 'PAID' ? all.length : all.length - 2 }
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // No clipboard on plain http (LAN address) or without permission: copy the old way.
    const area = document.body.appendChild(Object.assign(document.createElement('textarea'), { value: text }))
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  }
}

async function share(doc: Doc, company: string, mobile: boolean) {
  const text = `${KIND_WORD[doc.kind]} ${doc.number} from ${company}: ${plainRp(doc.total)}${
    doc.kind === 'invoice' && doc.balance > 0 && doc.due ? `. ${plainRp(doc.balance)} is due ${formatDate(doc.due)}.` : '.'
  }`
  if (mobile && navigator.share) {
    await navigator.share({ title: doc.number, text }).catch((e: DOMException) => {
      if (e.name !== 'AbortError') toast.error('Numa could not share the text.')
    })
  } else if (await copy(text)) toast.success('Text copied')
  else toast.error('Numa could not copy the text.')
}

const ORDER = ['CREATED', 'SENT', 'ACCEPTED', 'APPROVED', 'REJECTED', 'PAYMENT', 'PAID', 'CANCELLED']

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className="mb-1 text-section">{title}</h3>
      {children}
    </section>
  )
}

function Lines({ doc }: { doc: Doc }) {
  return (
    <>
      <ul className="divide-y divide-line">
        {doc.lines.map((line, i) => (
          <li key={i} className="flex justify-between gap-3 py-2.5">
            <span className="min-w-0">
              <span className="block font-medium break-words">{line.description}</span>
              <span className="num block text-caption text-muted">
                {line.quantity.toLocaleString('id-ID')} × {formatRp(line.unitPrice)}
                {!!line.taxRate && `, PPN ${line.taxRate}%`}
              </span>
            </span>
            <Money value={line.amount ?? 0} className="shrink-0" />
          </li>
        ))}
      </ul>
      <dl className="border-t border-line pt-2">
        {doc.tax !== 0 && (
          <>
            <Sum label="Subtotal" value={doc.subtotal} />
            <Sum label="PPN" value={doc.tax} />
          </>
        )}
        <Sum label="Total" value={doc.total} strong />
      </dl>
    </>
  )
}

function Sum({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 py-1 ${strong ? 'text-section' : 'text-muted'}`}>
      <dt>{label}</dt>
      <dd>
        <Money value={value} />
      </dd>
    </div>
  )
}

function Payments({ doc, onDelete }: { doc: Doc; onDelete?: (id: string) => void }) {
  return (
    <ul className="divide-y divide-line">
      {doc.payments.map((p) => (
        <li key={p.id} className="flex min-h-12 items-center gap-3 py-1.5">
          <span className="min-w-0 flex-1">
            <span className="block">{formatDate(p.date)}</span>
            {(!!p.pph23Withheld || p.reference || !p.transactionId) && (
              <span className="block text-caption break-words text-muted">
                {[
                  p.pph23Withheld ? `Tax withheld ${formatRp(p.pph23Withheld)}` : '',
                  p.reference ?? '',
                  p.transactionId ? '' : 'Already in the books',
                ]
                  .filter(Boolean)
                  .join(', ')}
              </span>
            )}
          </span>
          <Money value={p.amount} />
          {onDelete && (
            <Button variant="ghost" size="icon" aria-label={`Delete the payment of ${formatDate(p.date)}`} onClick={() => onDelete(p.id)}>
              <Trash size={18} />
            </Button>
          )}
        </li>
      ))}
    </ul>
  )
}

/** Debit and credit of every entry of the document. Loads when opened. */
function BookEntries({ entries }: { entries: Doc['entries'] }) {
  const [open, setOpen] = useState(false)
  const details = useQueries({
    queries: entries.map((e) => ({
      queryKey: ['transaction', e.transactionId],
      queryFn: () => api<TransactionDetail>(`/api/numa/transactions/${e.transactionId}`),
      enabled: open,
    })),
  })
  return (
    <details className="mt-6 group" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-section [&::-webkit-details-marker]:hidden">
        <CaretRight size={14} weight="bold" className="text-muted transition-transform group-open:rotate-90" />
        Book entries
      </summary>
      {entries.map((entry, i) => {
        const detail = details[i]
        return (
          <div key={entry.transactionId} className="border-t border-line py-3">
            <p className="flex flex-wrap items-center justify-between gap-x-3 text-caption text-muted">
              <span className="num">
                {entry.number}, {formatDate(entry.date)}
              </span>
              {entry.status === 'DRAFT' && <StatusDot tone="warn">Draft, not in the books yet</StatusDot>}
              {entry.status === 'VOID' && <StatusDot>Cancelled</StatusDot>}
            </p>
            {detail.isError && <p className="pt-1 text-caption text-bad">{detail.error.message}</p>}
            {detail.isPending && <div className="skeleton mt-2 h-10" />}
            {detail.data && (
              <table className="mt-1 w-full text-caption">
                <thead>
                  <tr className="text-muted">
                    <th className="py-1 text-left font-medium">Account</th>
                    <th className="py-1 pl-2 text-right font-medium">Debit</th>
                    <th className="py-1 pl-2 text-right font-medium">Credit</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.data.lines.map((line, j) => (
                    <tr key={j}>
                      <td className="py-1">{line.name}</td>
                      <td className="num py-1 pl-2 text-right whitespace-nowrap">{line.debit ? formatRp(line.debit) : ''}</td>
                      <td className="num py-1 pl-2 text-right whitespace-nowrap">{line.credit ? formatRp(line.credit) : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )
      })}
    </details>
  )
}

type Ask = { kind: 'cancel' | 'delete' } | { kind: 'payment' | 'file'; id: string }

export function DocDetail({
  kind,
  id,
  onDeleted,
  onOpen,
  full,
}: {
  kind: DocKind
  id: string
  onDeleted: () => void
  /** Show another document in the same place (invoice made from a quote). */
  onOpen: (kind: DocKind, id: string) => void
  /** On its own page, not in the panel. */
  full?: boolean
}) {
  const { can, session } = useSession()
  const mobile = useIsMobile()
  const refresh = useRefresh()
  const query = useDoc(kind, id)
  const doc = query.data
  const linkedQuote = useLinked('quote', kind === 'invoice' ? doc?.linkedQuoteNumber : undefined)
  const linkedInvoice = useLinked('invoice', kind === 'quote' ? doc?.linkedInvoiceNumber : undefined)
  const [ask, setAsk] = useState<Ask | null>(null)
  const [paying, setPaying] = useState(false)
  const [editing, setEditing] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const payKey = useOpenKey(paying)
  const editKey = useOpenKey(editing)

  const run = useMutation({
    mutationFn: (action: string) =>
      api<Doc | undefined>(`${docApi(kind, id)}/${action}`, { method: 'POST', body: action === 'reject' ? { reason } : undefined }),
    onSuccess: async (result, action) => {
      await refresh()
      if (action === 'convert') {
        toast.success('Invoice made. Check it, then mark it as sent.')
        onOpen('invoice', result!.id)
      } else if (action === 'duplicate') {
        toast.success('New draft quote made')
        onOpen('quote', result!.id)
      } else {
        setRejecting(false)
        const done: Record<string, string> = { send: 'Marked as sent', accept: 'Marked as accepted', approve: 'Saved to books', reject: 'Marked as rejected', cancel: 'Cancelled' }
        toast.success(done[action] ?? 'Saved')
      }
    },
    onError: (e, action) => action !== 'reject' && toast.error(e.message),
  })

  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      for (const file of files) {
        const body = new FormData()
        body.append('file', file)
        await api(`${docApi(kind, id)}/documents`, { method: 'POST', body })
      }
    },
    onSettled: refresh,
    onError: (e) => toast.error(e instanceof ApiError ? e.message : 'The file did not upload. Try again.'),
  })

  if (query.isPending) return <SkeletonRows rows={5} />
  if (!doc) return <ErrorState message={query.error?.message} onRetry={() => void query.refetch()} />

  const next = nextAction(doc)
  const status = stageInfo(doc.stage, doc.linkedInvoiceNumber && kind === 'quote' ? doc.linkedInvoiceNumber : undefined)
  const progress = steps(doc)
  const partial = doc.balance > 0 && doc.balance < doc.total
  const busy = run.isPending
  const perform = (action: Action) => {
    if (action === 'RECORD_PAYMENT') setPaying(true)
    else run.mutate(action === 'SEND' ? 'send' : action === 'ACCEPT' ? 'accept' : action === 'CONVERT' ? 'convert' : action === 'DUPLICATE' ? 'duplicate' : 'approve')
  }
  const has = (a: string) => doc.actions.includes(a)
  const draftEntry = doc.stage !== 'DRAFT' && doc.stage !== 'INVOICE_DRAFT' && doc.entries.some((e) => e.status === 'DRAFT')
  const canPay = can(kind === 'bill' ? 'BILL_MARK_PAID' : 'INVOICE_MARK_PAID')
  const canAttach = kind === 'invoice' ? can('INVOICE_EDIT') : kind === 'bill' && can('BILL_EDIT')
  const due = kind === 'quote' ? (doc.validUntil ? `Valid until ${formatDate(doc.validUntil)}` : '') : doc.stage === 'PAID' || doc.stage === 'CANCELLED' ? '' : dueText(doc.due, doc.stage)
  const partyPath = kind === 'bill' ? `/purchases/vendors/${doc.partyId}` : `/sales/customers/${doc.partyId}`

  return (
    <div className="pb-2">
      <Money value={doc.total} size="hero" className="block" />
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
        <StatusDot tone={status.tone}>{status.word}</StatusDot>
        {due && <span className={`text-caption ${doc.stage === 'OVERDUE' ? 'text-bad' : 'text-muted'}`}>{due}</span>}
        {partial && <span className="text-caption text-muted">{formatRp(doc.balance)} open</span>}
      </div>

      {progress && <Stepper steps={progress.steps} current={progress.current} className="mt-5" />}

      <div className="mt-5 flex items-center gap-2">
        {next && (
          <Button size="lg" className="flex-1" disabled={busy} onClick={() => perform(next)}>
            {LABEL[next]}
          </Button>
        )}
        {linkedInvoice.data && (
          <Button size="lg" className="flex-1" onClick={() => onOpen('invoice', linkedInvoice.data!.id)}>
            Open invoice
          </Button>
        )}
        {kind !== 'bill' && (
          <Button variant="secondary" size="lg" className={next || linkedInvoice.data ? '' : 'flex-1'} onClick={() => void share(doc, session?.company?.name ?? 'us', mobile)}>
            <ShareNetwork size={18} /> Share
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="secondary" size="lg" className="px-3" aria-label="More actions">
              <DotsThree size={20} weight="bold" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="z-[80]">
            {has('EDIT') && (
              <DropdownMenuItem onSelect={() => setEditing(true)}>
                <PencilSimple /> Edit
              </DropdownMenuItem>
            )}
            {doc.printUrl && (
              <DropdownMenuItem asChild>
                <a href={doc.printUrl} target="_blank" rel="noreferrer">
                  <Printer /> Print or save as PDF
                </a>
              </DropdownMenuItem>
            )}
            {has('CONVERT') && next !== 'CONVERT' && (
              <DropdownMenuItem onSelect={() => perform('CONVERT')}>
                <ArrowSquareOut /> Make invoice
              </DropdownMenuItem>
            )}
            {has('DUPLICATE') && next !== 'DUPLICATE' && (
              <DropdownMenuItem onSelect={() => perform('DUPLICATE')}>
                <Copy /> Duplicate
              </DropdownMenuItem>
            )}
            {!full && (
              <DropdownMenuItem asChild>
                <Link to={docPath(kind, id)}>
                  <ArrowSquareOut /> Open as a page
                </Link>
              </DropdownMenuItem>
            )}
            {has('REJECT') && (
              <DropdownMenuItem onSelect={() => setRejecting(true)}>
                <XCircle /> Mark as rejected
              </DropdownMenuItem>
            )}
            {has('CANCEL') && (
              <DropdownMenuItem onSelect={() => setAsk({ kind: 'cancel' })}>
                <X /> Cancel {KIND_WORD[kind].toLowerCase()}
              </DropdownMenuItem>
            )}
            {has('DELETE') && (
              <DropdownMenuItem onSelect={() => setAsk({ kind: 'delete' })}>
                <Trash /> Delete
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {draftEntry && (
        <p className="mt-3 rounded-md bg-warn-soft px-3 py-2 text-caption text-warn">
          The book entry is still a draft. A person who can save to books must finish it.
        </p>
      )}

      <KeyValue
        className="mt-4"
        items={[
          {
            label: kind === 'bill' ? 'Vendor' : 'Customer',
            value: (
              <Link to={partyPath} className="font-medium break-words text-primary">
                {doc.partyName}
              </Link>
            ),
          },
          { label: 'Number', value: <span className="break-all">{doc.number}</span> },
          ...(doc.vendorInvoiceNumber ? [{ label: "Vendor's number", value: <span className="break-all">{doc.vendorInvoiceNumber}</span> }] : []),
          { label: 'Date', value: formatDate(doc.date) },
          ...(kind !== 'quote' && doc.due ? [{ label: 'Due', value: formatDate(doc.due) }] : []),
          ...(linkedQuote.data
            ? [
                {
                  label: 'From quote',
                  value: (
                    <button type="button" className="font-medium break-all text-primary" onClick={() => onOpen('quote', linkedQuote.data!.id)}>
                      {doc.linkedQuoteNumber}
                    </button>
                  ),
                },
              ]
            : []),
          ...(kind === 'quote' && doc.title ? [{ label: 'Title', value: doc.title }] : []),
        ]}
      />

      <Block title="Lines">
        <Lines doc={doc} />
      </Block>

      {doc.payments.length > 0 && (
        <Block title="Payments">
          <Payments doc={doc} onDelete={canPay ? (paymentId) => setAsk({ kind: 'payment', id: paymentId }) : undefined} />
        </Block>
      )}

      {doc.faktur && (
        <Block title="Tax invoice (Faktur)">
          <KeyValue
            items={[
              { label: 'Number', value: <span className="break-all">{doc.faktur.number}</span> },
              ...(doc.faktur.date ? [{ label: 'Date', value: formatDate(doc.faktur.date) }] : []),
            ]}
          />
        </Block>
      )}

      {(doc.notes || doc.terms) && (
        <Block title="Notes">
          {doc.notes && <p className="whitespace-pre-line break-words">{doc.notes}</p>}
          {doc.terms && <p className="mt-2 text-caption whitespace-pre-line break-words text-muted">{doc.terms}</p>}
        </Block>
      )}

      {kind !== 'quote' && (doc.documents.length > 0 || canAttach) && (
        <Block title="Attachments">
          <Attachments
            files={doc.documents}
            busy={upload.isPending}
            href={(f: DocumentRef) => `/documents/${f.id}/view`}
            onAdd={canAttach ? (files) => upload.mutate(files) : undefined}
            onRemove={canAttach ? (f) => setAsk({ kind: 'file', id: f.id }) : undefined}
          />
        </Block>
      )}

      {doc.entries.length > 0 && can('TRANSACTION_VIEW') && <BookEntries entries={doc.entries} />}

      {doc.timeline.length > 0 && (
        <Block title="History">
          <ol>
            {/* Payment events carry a date only, so order by day first, then by what can happen when. */}
            {[...doc.timeline].sort((a, b) => a.at.slice(0, 10).localeCompare(b.at.slice(0, 10)) || ORDER.indexOf(a.type) - ORDER.indexOf(b.type)).map((event, i) => (
              <li key={i} className="flex justify-between gap-3 py-1 text-caption">
                <span>{event.text}</span>
                <span className="num shrink-0 text-muted">{formatDate(event.at)}</span>
              </li>
            ))}
          </ol>
        </Block>
      )}

      {payKey > 0 && <PaymentSheet key={payKey} open={paying} onOpenChange={setPaying} doc={doc} />}
      {editKey > 0 && <DocForm key={editKey} open={editing} onClose={() => setEditing(false)} side={kind === 'bill' ? 'purchases' : 'sales'} doc={doc} onSaved={() => setEditing(false)} />}

      <FormSheet
        open={rejecting}
        onOpenChange={setRejecting}
        title="Mark as rejected"
        submitLabel="Mark as rejected"
        busy={busy}
        error={run.isError && run.variables === 'reject' ? run.error.message : null}
        onSubmit={() => run.mutate('reject')}
      >
        <Field label="Why did the customer say no?" hint="Optional">
          {(fieldId) => <Textarea id={fieldId} value={reason} onChange={(e) => setReason(e.target.value)} />}
        </Field>
      </FormSheet>

      <ConfirmDialog
        open={ask !== null}
        onOpenChange={(o) => !o && setAsk(null)}
        destructive
        title={
          ask?.kind === 'payment' ? 'Delete this payment?' : ask?.kind === 'file' ? 'Delete this file?' : ask?.kind === 'cancel' ? `Cancel this ${KIND_WORD[kind].toLowerCase()}?` : `Delete this ${KIND_WORD[kind].toLowerCase()}?`
        }
        description={
          ask?.kind === 'payment'
            ? 'The amount is open again. Numa cancels the book entry of the payment.'
            : ask?.kind === 'file'
              ? 'The file is removed. You cannot get it back.'
              : ask?.kind === 'cancel'
                ? `${doc.number} stays in the list as cancelled. Numa removes its book entries.`
                : `${doc.number} is removed. You cannot get it back.`
        }
        confirmLabel={ask?.kind === 'cancel' ? `Cancel ${KIND_WORD[kind].toLowerCase()}` : 'Delete'}
        cancelLabel="Keep it"
        onConfirm={async () => {
          if (!ask) return
          if (ask.kind === 'cancel') {
            await api(`${docApi(kind, id)}/cancel`, { method: 'POST' })
            toast.success('Cancelled')
          } else if (ask.kind === 'payment') {
            await api(`${docApi(kind, id)}/payments/${ask.id}`, { method: 'DELETE' })
            toast.success('Payment deleted')
          } else if (ask.kind === 'file') {
            await api(`/api/documents/${ask.id}`, { method: 'DELETE' })
          } else {
            await api(docApi(kind, id), { method: 'DELETE' })
            toast.success('Deleted')
            onDeleted()
          }
          await refresh()
        }}
      />
    </div>
  )
}

/** `?doc=invoice:<id>` opens the panel on any list page. */
export const docParam = (kind: DocKind, id: string) => `${kind}:${id}`
const parse = (value: string) => value.split(':') as [DocKind, string]

export function DocPanel() {
  const navigate = useNavigate()
  const location = useLocation()
  return (
    <DetailPanel param="doc" title="Details">
      {(value) => {
        const [kind, id] = parse(value)
        const swap = (nextValue: string | null) => {
          const params = new URLSearchParams(location.search)
          if (nextValue) params.set('doc', nextValue)
          else params.delete('doc')
          void navigate({ search: params.toString() }, { replace: true, state: location.state, preventScrollReset: true })
        }
        return <DocDetail key={value} kind={kind} id={id} onDeleted={() => swap(null)} onOpen={(k, next) => swap(docParam(k, next))} />
      }}
    </DetailPanel>
  )
}

export function DocPage({ kind, id }: { kind: DocKind; id: string }) {
  const navigate = useNavigate()
  const query = useDoc(kind, id)
  const list = kind === 'bill' ? '/purchases' : '/sales'
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={query.data ? `${KIND_WORD[kind]} ${query.data.number}` : KIND_WORD[kind]} back={list} />
      <Group className="p-4 md:p-6">
        <DocDetail key={`${kind}:${id}`} kind={kind} id={id} full onDeleted={() => void navigate(list, { replace: true })} onOpen={(k, next) => void navigate(docPath(k, next))} />
      </Group>
    </div>
  )
}
