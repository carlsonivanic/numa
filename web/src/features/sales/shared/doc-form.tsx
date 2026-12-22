import { useQuery } from '@tanstack/react-query'
import { Paperclip, X } from '@phosphor-icons/react'
import { type KeyboardEvent, useState } from 'react'
import { toast } from 'sonner'
import { DateField, Field, FormSheet, Money, PickerField, type PickerOption, Segmented } from '@/components/kit'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { api, ApiError } from '@/lib/api'
import { useSession } from '@/lib/session'
import { addDays, type Doc, docApi, type DocKind, type Side, today, useAccounts, usable, useRefresh } from './data'
import { useLeaveGuard } from './leave'
import { lineKey, Lines, type LineState } from './lines'
import { parseQuantity, totals } from './money-math'
import { partyApi, PartyForm, type PartyRecord } from './party-form'

const PPN_RATE = 11
const TERM_DAYS = 14

interface Option extends PickerOption {
  days?: number | null
  expenseCode?: string | null
}
const option = (p: PartyRecord): Option => ({ id: p.id, label: p.name, days: p.paymentTermDays, expenseCode: p.defaultExpenseAccountCode })

export function DocForm({
  open,
  onClose,
  side,
  doc,
  initialKind,
  initialPartyId,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  side: Side
  /** Set to change a draft. */
  doc?: Doc
  initialKind?: DocKind
  initialPartyId?: string
  onSaved: (kind: DocKind, id: string) => void
}) {
  const { can, session } = useSession()
  const refresh = useRefresh()
  const bill = side === 'purchases'
  const partyType = bill ? 'vendor' : 'client'
  const partyWord = bill ? 'Vendor' : 'Customer'
  const [kind, setKind] = useState<DocKind>(doc?.kind ?? initialKind ?? (bill ? 'bill' : 'invoice'))
  const quote = kind === 'quote'
  const accounts = useAccounts()
  const categories = accounts.data && usable(accounts.data).filter((a) => a.type === (bill ? 'EXPENSE' : 'REVENUE'))
  const defaultRate = session?.company?.isPkp ? PPN_RATE : 0

  const [date, setDate] = useState(doc?.date ?? today)
  const [end, setEnd] = useState<string | null>((doc?.kind === 'quote' ? doc.validUntil : doc?.due) ?? null)
  const [party, setParty] = useState<Option | null>(doc ? { id: doc.partyId, label: doc.partyName } : null)
  const preset = useQuery({
    queryKey: ['party', partyType, initialPartyId],
    queryFn: () => api<PartyRecord>(`${partyApi(partyType)}/${initialPartyId}`),
    enabled: !doc && !!initialPartyId,
  })
  const chosen: Option | null = party ?? (preset.data ? option(preset.data) : null)
  const due = end ?? addDays(date, chosen?.days ?? TERM_DAYS)

  const [taxRate, setTaxRate] = useState(() => (doc ? Math.max(0, ...doc.lines.map((l) => l.taxRate ?? 0)) : defaultRate))
  const newLine = (): LineState => ({ key: lineKey(), description: '', quantity: '1', unitPrice: null, taxRate })
  const [lines, setLines] = useState<LineState[]>(() =>
    doc
      ? doc.lines.map((l) => ({
          key: lineKey(),
          productId: l.productId,
          productName: l.productId ? l.description : undefined,
          description: l.description,
          quantity: String(l.quantity).replace('.', ','),
          unitPrice: l.unitPrice,
          categoryId: (bill ? l.expenseAccountId : l.incomeAccountId) ?? undefined,
          taxRate: l.taxRate ?? 0,
        }))
      : [newLine()],
  )
  const [vendorNumber, setVendorNumber] = useState(doc?.vendorInvoiceNumber ?? '')
  const [title, setTitle] = useState(doc?.kind === 'quote' ? (doc.title ?? '') : '')
  const [notes, setNotes] = useState(doc?.notes ?? '')
  const [terms, setTerms] = useState(doc?.terms ?? '')
  const [signerName, setSignerName] = useState(doc?.signerName ?? '')
  const [signerTitle, setSignerTitle] = useState(doc?.signerTitle ?? '')
  const [project, setProject] = useState<PickerOption | null>(null)
  const [files, setFiles] = useState<File[]>([])
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({})
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [adding, setAdding] = useState<string | null>(null)
  const [addKey, setAddKey] = useState(0)

  const projects = useQuery({
    queryKey: ['projects'],
    queryFn: async () => {
      const result = await api<{ items: { id: string; name: string; code?: string }[] } | { id: string; name: string }[]>('/api/numa/projects?status=ACTIVE&size=200')
      return Array.isArray(result) ? result : result.items
    },
    enabled: !bill && can('PROJECT_VIEW'),
    retry: false,
  })
  const projectId = project?.id ?? doc?.projectId
  const projectName = project?.label ?? projects.data?.find((p) => p.id === projectId)?.name

  const snapshot = JSON.stringify([kind, party?.id, date, end, lines.map(({ key: _, ...l }) => l), vendorNumber, title, notes, terms, signerName, signerTitle, project?.id, files.length, taxRate])
  const [initial] = useState(snapshot)
  const dirty = snapshot !== initial
  const guard = useLeaveGuard(open && dirty)
  const close = () => {
    guard.allow()
    onClose()
  }

  // A vendor's usual category goes on lines that have none.
  const usual = bill ? categories?.find((c) => c.code === chosen?.expenseCode)?.id : undefined
  const filled = usual ? lines.map((l) => (l.categoryId ? l : { ...l, categoryId: usual })) : lines
  const sums = totals(filled.map((l) => ({ quantity: parseQuantity(l.quantity) || 0, unitPrice: l.unitPrice ?? 0, taxRate: l.taxRate })))

  const approve = bill ? can('BILL_APPROVE') : can('INVOICE_SEND')
  const approveLabel = bill ? 'Save to books' : 'Save and mark as sent'

  // Checked on every change, shown after the first try to save.
  const problems = () => {
    const next: Record<string, string> = {}
    if (!chosen) next.party = `Choose a ${partyWord.toLowerCase()}.`
    if (!date) next.date = 'Choose a date.'
    else if (due < date) next.due = quote ? 'This date is before the quote date.' : 'This date is before the document date.'
    if (filled.length === 0) next.lines = 'Add at least one line.'
    for (const line of filled) {
      if (!line.description.trim()) next[`${line.key}.description`] = 'Say what this is for.'
      if (!(parseQuantity(line.quantity) > 0)) next[`${line.key}.quantity`] = 'Enter a number above 0.'
      if (line.unitPrice === null) next[`${line.key}.price`] = 'Enter a price.'
      if (categories && !line.categoryId) next[`${line.key}.category`] = 'Choose a category.'
    }
    return next
  }
  const missing = tried ? problems() : {}
  const errors: Record<string, string> = { ...serverErrors, ...missing }

  const save = async (andApprove: boolean) => {
    if (busy) return
    setFailure('')
    setTried(true)
    setServerErrors({})
    if (Object.keys(problems()).length > 0) return
    setBusy(true)
    const body = {
      number: doc?.number,
      date,
      notes,
      lines: filled.map((l) => ({
        description: l.description.trim(),
        quantity: parseQuantity(l.quantity),
        unitPrice: l.unitPrice,
        taxRate: l.taxRate || undefined,
        productId: l.productId,
        [bill ? 'expenseAccountId' : 'incomeAccountId']: l.categoryId,
      })),
      ...(bill
        ? { vendorId: chosen!.id, vendorInvoiceNumber: vendorNumber.trim(), dueDate: due }
        : {
            clientId: chosen!.id,
            projectId,
            signerName,
            signerTitle,
            // Empty terms on a new quote means: use the company's usual terms.
            ...(quote ? { validUntil: due, title, terms: doc ? terms : terms || undefined } : { dueDate: due }),
          }),
    }
    let id: string
    try {
      const saved = await api<Doc>(docApi(kind, doc?.id), { method: doc ? 'PUT' : 'POST', body })
      id = saved.id
    } catch (e) {
      setBusy(false)
      setServerErrors(e instanceof ApiError ? e.fieldErrors : {})
      setFailure(e instanceof Error ? e.message : 'The request did not work. Try again.')
      return
    }
    // The document exists now. A later step that fails must not make a second one.
    let problem = ''
    try {
      for (const file of files) {
        const data = new FormData()
        data.append('file', file)
        await api(`${docApi(kind, id)}/documents`, { method: 'POST', body: data })
      }
    } catch (e) {
      problem = `A file did not upload. ${e instanceof Error ? e.message : ''}`
    }
    if (andApprove) {
      try {
        await api(`${docApi(kind, id)}/${bill ? 'approve' : 'send'}`, { method: 'POST' })
      } catch (e) {
        problem = `${e instanceof Error ? e.message : ''} The draft is saved.`
      }
    }
    await refresh()
    if (problem) toast.error(problem)
    else toast.success(andApprove ? (bill ? 'Saved to books' : 'Saved and marked as sent') : 'Draft saved')
    guard.allow()
    setBusy(false)
    onSaved(kind, id)
  }

  const noEnter = (e: KeyboardEvent) => {
    // Enter in a field must not save to books by accident.
    if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault()
  }

  return (
    <>
      <FormSheet
        wide
        open={open}
        onOpenChange={(o) => !o && close()}
        title={doc ? `Edit ${kind}` : `New ${kind}`}
        submitLabel={approve ? approveLabel : 'Save draft'}
        onSubmit={() => void save(approve)}
        secondary={approve ? { label: 'Save draft', onClick: () => void save(false) } : undefined}
        busy={busy}
        error={Object.keys(missing).length > 0 ? 'Some information is missing. Check the marked fields.' : failure}
        dirty={dirty}
        summary={
          <div className="flex items-baseline justify-between gap-3 md:block">
            <span className="text-caption text-muted">Total</span>
            <Money value={sums.total} size="stat" className="md:block" />
          </div>
        }
      >
        <div className="flex flex-col gap-4" onKeyDown={noEnter}>
          {!bill && !doc && (
            <Segmented
              label="Document type"
              value={kind as 'quote' | 'invoice'}
              onChange={setKind}
              options={[
                { value: 'quote', label: 'Quote' },
                { value: 'invoice', label: 'Invoice' },
              ]}
            />
          )}
          <Field label={partyWord} error={errors.party}>
            {(id) => (
              <PickerField
                id={id}
                title={partyWord}
                invalid={!!errors.party}
                queryKey={[partyType]}
                value={chosen}
                onChange={setParty}
                load={async (q) => (await api<{ items: PartyRecord[] }>(`${partyApi(partyType)}?active=true&size=30&search=${encodeURIComponent(q)}`)).items.map(option)}
                createLabel={`New ${partyWord.toLowerCase()}`}
                onCreate={
                  can(bill ? 'VENDOR_CREATE' : 'CLIENT_CREATE')
                    ? (q) => {
                        setAdding(q)
                        setAddKey((k) => k + 1)
                      }
                    : undefined
                }
              />
            )}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date" error={errors.date}>
              {(id) => <DateField id={id} value={date} onChange={setDate} />}
            </Field>
            <Field label={quote ? 'Valid until' : 'Due'} error={errors.due ?? errors.dueDate}>
              {(id) => <DateField id={id} value={due} onChange={setEnd} min={date} invalid={!!errors.due} />}
            </Field>
          </div>
          {bill && (
            <Field label="Vendor's invoice number" hint="The number on the paper or PDF you got.">
              {(id) => <Input id={id} value={vendorNumber} onChange={(e) => setVendorNumber(e.target.value)} maxLength={100} />}
            </Field>
          )}
          {!bill && projects.data && projects.data.length > 0 && (
            <Field label="Project (optional)">
              {(id) => (
                <PickerField
                  id={id}
                  title="Project"
                  queryKey={['projects']}
                  value={projectId ? { id: projectId, label: projectName ?? 'Project' } : null}
                  onChange={setProject}
                  load={async (q) => projects.data.filter((p) => p.name.toLowerCase().includes(q.toLowerCase())).map((p) => ({ id: p.id, label: p.name }))}
                />
              )}
            </Field>
          )}

          <Lines lines={filled} onChange={setLines} errors={errors} categories={categories} bill={bill} newLine={newLine} />

          <div className="border-t border-line pt-2">
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                className="size-5 accent-primary"
                checked={taxRate > 0}
                onChange={(e) => {
                  const rate = e.target.checked ? PPN_RATE : 0
                  setTaxRate(rate)
                  setLines(filled.map((l) => ({ ...l, taxRate: rate })))
                }}
              />
              <span className="flex-1">{bill ? 'The vendor charges PPN' : `Add PPN ${PPN_RATE}%`}</span>
              {sums.tax > 0 && <Money value={sums.tax} />}
            </label>
            {sums.tax > 0 && (
              <p className="flex justify-between gap-3 text-muted">
                <span>Before tax</span>
                <Money value={sums.subtotal} />
              </p>
            )}
          </div>

          {bill && !doc && can('BILL_EDIT') && (
            <div>
              {files.map((file, i) => (
                <div key={i} className="flex min-h-11 items-center gap-2">
                  <span className="min-w-0 flex-1 truncate">{file.name}</span>
                  <Button variant="ghost" size="icon-sm" aria-label={`Remove ${file.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}>
                    <X size={16} />
                  </Button>
                </div>
              ))}
              <label className="relative inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md font-semibold text-primary focus-within:outline-2 focus-within:outline-primary">
                <Paperclip size={18} /> Add the vendor's invoice file
                <input
                  type="file"
                  multiple
                  accept="image/*,application/pdf"
                  className="absolute inset-0 cursor-pointer opacity-0"
                  onChange={(e) => {
                    setFiles([...files, ...(e.target.files ?? [])])
                    e.target.value = ''
                  }}
                />
              </label>
            </div>
          )}

          <details>
            <summary className="flex min-h-9 cursor-pointer items-center font-medium text-primary">More details</summary>
            <div className="flex flex-col gap-4 pt-2">
              {quote && (
                <Field label="Title" error={errors.title}>
                  {(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={255} />}
                </Field>
              )}
              <Field label="Notes">{(id) => <Textarea id={id} value={notes} onChange={(e) => setNotes(e.target.value)} />}</Field>
              {quote && (
                <Field label="Terms" hint={doc ? undefined : 'Empty: the usual terms of your company.'}>
                  {(id) => <Textarea id={id} value={terms} onChange={(e) => setTerms(e.target.value)} />}
                </Field>
              )}
              {!bill && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Signer" hint="Empty: the company default.">
                    {(id) => <Input id={id} value={signerName} onChange={(e) => setSignerName(e.target.value)} maxLength={255} />}
                  </Field>
                  <Field label="Signer's job title">
                    {(id) => <Input id={id} value={signerTitle} onChange={(e) => setSignerTitle(e.target.value)} maxLength={255} />}
                  </Field>
                </div>
              )}
            </div>
          </details>
        </div>
        {addKey > 0 && (
          <PartyForm
            key={addKey}
            type={partyType}
            open={adding !== null}
            onClose={() => setAdding(null)}
            initialName={adding ?? ''}
            onSaved={(saved) => {
              setParty(option(saved))
              setAdding(null)
            }}
          />
        )}
      </FormSheet>
      {guard.dialog}
    </>
  )
}
