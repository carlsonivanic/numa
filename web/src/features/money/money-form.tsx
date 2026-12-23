import { useMutation } from '@tanstack/react-query'
import { Paperclip, Plus, Trash, X } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { DateField, Field, FormSheet, MoneyInput, PickerField, type PickerOption } from '@/components/kit'
import { Button } from '@/components/ui/button'
import { fieldStyles, Input } from '@/components/ui/input'
import { today, usable, useAccounts, useRefresh } from '@/features/sales/shared/data'
import { api, ApiError, useIdempotencyKey } from '@/lib/api'
import { formatDate, formatRp } from '@/lib/format'
import { useSession } from '@/lib/session'
import type { Account, MoneyRequest, Page, TransactionDetail, TransactionRow } from '@/lib/types'
import { cn } from '@/lib/utils'

export type MoneyKind = MoneyRequest['kind']
export interface MoneyPreset {
  kind: MoneyKind
  amount?: number | null
  date?: string
  accountId?: string
  categoryId?: string
  toAccountId?: string
  description?: string
}

/** The form values behind a two-line transaction, to edit it or copy it. */
export function presetOf(tx: TransactionDetail, asNew: boolean): MoneyPreset {
  const debit = tx.lines.find((l) => l.debit > 0)?.accountId
  const credit = tx.lines.find((l) => l.credit > 0)?.accountId
  const kind = tx.direction === 'IN' ? 'IN' : tx.direction === 'OUT' ? 'OUT' : 'TRANSFER'
  return {
    kind,
    amount: tx.amount,
    date: asNew ? today() : tx.date,
    description: tx.description,
    accountId: kind === 'IN' ? debit : credit,
    categoryId: kind === 'IN' ? credit : kind === 'OUT' ? debit : undefined,
    toAccountId: kind === 'TRANSFER' ? debit : undefined,
  }
}

const LAST_ACCOUNT = 'numa-money-account'
const TITLE = { IN: 'Money in', OUT: 'Money out', TRANSFER: 'Move money' }

const TYPE_WORD = { ASSET: 'Things you own', LIABILITY: 'Debts', EQUITY: "Owner's money", REVENUE: 'Income', EXPENSE: 'Expenses' }

/** Categories grouped by their parent, the ones used most first. */
async function loadCategories(kind: 'IN' | 'OUT', accounts: Account[], query: string): Promise<PickerOption[]> {
  const recent = await api<Page<TransactionRow>>(`/api/numa/transactions?direction=${kind}&size=200`)
  const used = new Map<string, number>()
  for (const row of recent.items) used.set(row.categoryName, (used.get(row.categoryName) ?? 0) + 1)
  const byId = new Map(accounts.map((a) => [a.id, a]))
  const main = kind === 'IN' ? 'REVENUE' : 'EXPENSE'
  const q = query.toLowerCase()
  const all = usable(accounts)
    .filter((a) => !a.isCashBank && a.name.toLowerCase().includes(q))
    .sort((a, b) => Number(b.type === main) - Number(a.type === main) || a.code.localeCompare(b.code))
  const option = (a: Account, group: string) => ({ id: a.id, label: a.name, group })
  const often = query
    ? []
    : all
        .filter((a) => used.has(a.name))
        .sort((a, b) => used.get(b.name)! - used.get(a.name)!)
        .slice(0, 5)
  return [
    ...often.map((a) => option(a, 'Used most')),
    ...all
      .filter((a) => !often.includes(a))
      .map((a) => {
        const parent = byId.get(a.parentId ?? '')
        return option(a, parent?.parentId ? parent.name : TYPE_WORD[a.type])
      }),
  ]
}

function AccountSelect({ id, value, accounts, onChange }: { id: string; value: string; accounts: Account[]; onChange: (id: string) => void }) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={fieldStyles}>
      {accounts.map((a) => (
        <option key={a.id} value={a.id}>
          {a.name}
        </option>
      ))}
    </select>
  )
}

async function upload(transactionId: string, files: File[]) {
  for (const file of files) {
    const body = new FormData()
    body.append('file', file)
    await api(`/api/transactions/${transactionId}/documents`, { method: 'POST', body }).catch(() =>
      toast.error(`${file.name} did not upload. Open the entry to add it again.`),
    )
  }
}

/** Money in, money out, or a move between your accounts. Amount first. */
export function MoneyForm({
  open,
  onOpenChange,
  preset,
  editId,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  preset: MoneyPreset
  editId?: string
  onSaved?: (id: string) => unknown
}) {
  const { kind } = preset
  const transfer = kind === 'TRANSFER'
  const { can } = useSession()
  const refresh = useRefresh()
  const { key, renew } = useIdempotencyKey()
  const accounts = useAccounts()
  const cash = usable(accounts.data ?? []).filter((a) => a.isCashBank)
  const [amount, setAmount] = useState<number | null>(preset.amount ?? null)
  const [date, setDate] = useState(preset.date ?? today())
  const [picked, setPicked] = useState(preset.accountId ?? localStorage.getItem(LAST_ACCOUNT) ?? '')
  const [to, setTo] = useState(preset.toAccountId ?? '')
  const [category, setCategory] = useState(preset.categoryId ?? '')
  const [description, setDescription] = useState(preset.description ?? '')
  const [files, setFiles] = useState<File[]>([])
  const [asDraft, setAsDraft] = useState(!!editId)
  const [tried, setTried] = useState(false)
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({})

  // After the menu that opened the form gave the focus back: the amount is the first thing to type.
  useEffect(() => {
    if (!open) return
    const timer = setTimeout(() => document.querySelector<HTMLInputElement>('[data-money-amount]')?.focus(), 80)
    return () => clearTimeout(timer)
  }, [open])

  const account = cash.find((a) => a.id === picked) ?? cash[0]
  const target = cash.find((a) => a.id === to && a.id !== account?.id) ?? cash.find((a) => a.id !== account?.id)
  const chosen = accounts.data?.find((a) => a.id === category)
  const draft = asDraft || !can('TRANSACTION_POST')
  const text = description.trim() || (transfer ? `Move money to ${target?.name ?? ''}` : (chosen?.name ?? ''))

  const save = useMutation({
    mutationFn: async () => {
      const body: MoneyRequest = {
        kind,
        date,
        amount: amount!,
        accountId: account!.id,
        categoryId: transfer ? undefined : category,
        toAccountId: transfer ? target?.id : undefined,
        description: text.slice(0, 500),
        saveAsDraft: draft,
      }
      const saved = await api<{ id: string }>(editId ? `/api/numa/money/${editId}` : '/api/numa/money', {
        method: editId ? 'PUT' : 'POST',
        idempotencyKey: editId ? undefined : key,
        body,
      })
      await upload(saved.id, files)
      await onSaved?.(saved.id)
      return saved
    },
    onSuccess: async () => {
      localStorage.setItem(LAST_ACCOUNT, account!.id)
      renew()
      await refresh()
      toast.success(draft ? 'Draft saved' : `${TITLE[kind]} recorded`)
      onOpenChange(false)
    },
    onError: (e) => e instanceof ApiError && setServerErrors(e.fieldErrors),
  })

  const problems = () => {
    const next: Record<string, string> = {}
    if (!amount) next.amount = 'Enter the amount.'
    if (!account) next.accountId = 'Choose an account.'
    if (transfer && !target) next.toAccountId = 'You need a second bank or cash account.'
    if (!transfer && !category) next.categoryId = 'Choose a category.'
    if (!date) next.date = 'Choose a date.'
    else if (!draft && date > today()) next.date = 'The date cannot be in the future.'
    return next
  }
  const errors: Record<string, string> = { ...serverErrors, ...(tried ? problems() : {}) }
  const submit = () => {
    setTried(true)
    setServerErrors({})
    if (Object.keys(problems()).length === 0) save.mutate()
  }
  const changed = amount !== (preset.amount ?? null) || description !== (preset.description ?? '') || files.length > 0

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={editId ? `Edit ${TITLE[kind].toLowerCase()}` : TITLE[kind]}
      amounts
      submitLabel={draft ? 'Save draft' : transfer ? 'Move money' : kind === 'IN' ? 'Record money in' : 'Record money out'}
      onSubmit={submit}
      busy={save.isPending}
      error={save.error?.message ?? accounts.error?.message}
      dirty={!save.isSuccess && changed}
    >
      <Field label="Amount" error={errors.amount}>
        {(id) => <MoneyInput id={id} big autoFocus data-money-amount value={amount} onChange={setAmount} aria-invalid={!!errors.amount} />}
      </Field>
      <Field label={transfer ? 'From' : kind === 'IN' ? 'Money goes to' : 'Paid from'} error={errors.accountId}>
        {(id) => <AccountSelect id={id} value={account?.id ?? ''} accounts={cash} onChange={setPicked} />}
      </Field>
      {transfer ? (
        <Field label="To" error={errors.toAccountId}>
          {(id) => <AccountSelect id={id} value={target?.id ?? ''} accounts={cash.filter((a) => a.id !== account?.id)} onChange={setTo} />}
        </Field>
      ) : (
        <Field label="Category" error={errors.categoryId}>
          {(id) => (
            <PickerField
              id={id}
              title="Category"
              queryKey={['category', kind, String(accounts.data?.length ?? 0)]}
              value={chosen ? { id: chosen.id, label: chosen.name } : null}
              onChange={(o) => setCategory(o.id)}
              load={(q) => loadCategories(kind, accounts.data ?? [], q)}
              invalid={!!errors.categoryId}
            />
          )}
        </Field>
      )}
      <Field label="Date" error={errors.date}>
        {(id) => <DateField id={id} value={date} onChange={setDate} max={draft ? undefined : today()} />}
      </Field>
      <Field label="What was it for?" error={errors.description}>
        {(id) => <Input id={id} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} placeholder={chosen?.name ?? 'For example: internet December'} />}
      </Field>
      <div>
        <label className="flex min-h-11 cursor-pointer items-center gap-2 font-medium text-primary focus-within:underline">
          <Paperclip size={18} /> Add a receipt or file
          <input type="file" multiple accept="image/*,application/pdf" className="sr-only" onChange={(e) => {
            setFiles([...files, ...(e.target.files ?? [])])
            e.target.value = ''
          }} />
        </label>
        {files.map((f, i) => (
          <p key={i} className="flex items-center justify-between gap-2 text-caption">
            <span className="truncate">{f.name}</span>
            <Button variant="ghost" size="icon-sm" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}>
              <X size={16} />
            </Button>
          </p>
        ))}
      </div>
      {can('TRANSACTION_POST') && (
        <label className="flex min-h-11 items-start gap-3">
          <input type="checkbox" checked={asDraft} onChange={(e) => setAsDraft(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" />
          <span>
            Save as draft
            <span className="block text-caption text-muted">A draft does not change your balances.</span>
          </span>
        </label>
      )}
      {!!amount && account && (transfer ? target : chosen) && (
        <p aria-live="polite" className={cn('rounded-md px-3 py-2.5', draft ? 'bg-warn-soft' : 'bg-primary-soft')}>
          {draft ? 'Draft: ' : ''}
          {formatRp(amount)}{' '}
          {transfer ? `moves from ${account.name} to ${target!.name}` : kind === 'IN' ? `comes into ${account.name} as ${chosen!.name}` : `goes out of ${account.name} for ${chosen!.name}`} on{' '}
          {date ? formatDate(date) : '…'}.
        </p>
      )}
    </FormSheet>
  )
}

interface Line {
  key: number
  accountId: string
  debit: number | null
  credit: number | null
}
let lineKey = 0
const emptyLine = (): Line => ({ key: ++lineKey, accountId: '', debit: null, credit: null })

/** Free debit and credit lines, for accountants. */
export function JournalForm({ open, onOpenChange, from }: { open: boolean; onOpenChange: (open: boolean) => void; from?: TransactionDetail }) {
  const { can } = useSession()
  const refresh = useRefresh()
  const accounts = useAccounts()
  const choices = usable(accounts.data ?? [])
  const [date, setDate] = useState(today)
  const [description, setDescription] = useState(from?.description ?? '')
  const [lines, setLines] = useState<Line[]>(() =>
    from ? from.lines.map((l) => ({ key: ++lineKey, accountId: l.accountId, debit: l.debit || null, credit: l.credit || null })) : [emptyLine(), emptyLine()],
  )
  const [tried, setTried] = useState(false)
  // A created entry is kept, so a failed "save to books" does not make a second one.
  const [createdId, setCreatedId] = useState<string | null>(null)
  const debit = lines.reduce((s, l) => s + (l.debit ?? 0), 0)
  const credit = lines.reduce((s, l) => s + (l.credit ?? 0), 0)
  const patch = (key: number, change: Partial<Line>) => setLines((all) => all.map((l) => (l.key === key ? { ...l, ...change } : l)))
  const problem = !description.trim()
    ? 'Write what this entry is for.'
    : lines.some((l) => !l.accountId || !(l.debit || l.credit))
      ? 'Each line needs an account and a debit or a credit.'
      : debit !== credit
        ? 'Debit and credit must be the same.'
        : ''

  const save = useMutation({
    mutationFn: async () => {
      let id = createdId
      if (!id) {
        const made = await api<{ transactionId: string }>('/api/transactions/journal-entry', {
          method: 'POST',
          body: { transactionDate: date, description: description.trim(), lines: lines.map((l) => ({ accountId: l.accountId, debit: l.debit ?? 0, credit: l.credit ?? 0 })) },
        })
        id = made.transactionId
        setCreatedId(id)
      }
      if (can('TRANSACTION_POST')) await api(`/api/transactions/${id}/post`, { method: 'POST' })
    },
    onSuccess: async () => {
      await refresh()
      toast.success(can('TRANSACTION_POST') ? 'Saved to books' : 'Draft saved')
      onOpenChange(false)
    },
    onError: () => void refresh(),
  })

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      wide
      amounts
      title="Manual journal"
      submitLabel={can('TRANSACTION_POST') ? 'Save to books' : 'Save draft'}
      onSubmit={() => {
        setTried(true)
        if (!problem) save.mutate()
      }}
      busy={save.isPending}
      error={(save.error && (createdId ? `${save.error.message} The entry is kept as a draft.` : save.error.message)) || (tried && problem) || null}
      dirty={!save.isSuccess && !createdId && (description !== (from?.description ?? '') || (!from && debit + credit > 0))}
      summary={
        <p aria-live="polite" className={cn('num text-caption', debit === credit ? 'text-muted' : 'font-semibold text-bad')}>
          Debit {formatRp(debit)} · Credit {formatRp(credit)}
          {debit !== credit && ` · ${formatRp(Math.abs(debit - credit))} apart`}
        </p>
      }
    >
      <div className="grid gap-4 md:grid-cols-[11rem_1fr]">
        <Field label="Date">{(id) => <DateField id={id} value={date} onChange={setDate} max={today()} />}</Field>
        <Field label="What is it for?">{(id) => <Input id={id} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} />}</Field>
      </div>
      {lines.map((line, i) => (
        <fieldset key={line.key} className="grid grid-cols-2 gap-2 border-t border-line pt-3 md:grid-cols-[1fr_9rem_9rem_2.5rem] md:items-end">
          <legend className="sr-only">Line {i + 1}</legend>
          <Field label="Account" className="col-span-2 md:col-span-1">
            {(id) => (
              <select id={id} value={line.accountId} onChange={(e) => patch(line.key, { accountId: e.target.value })} className={fieldStyles}>
                <option value="">Choose</option>
                {choices.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} {a.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Debit">{(id) => <MoneyInput id={id} value={line.debit} onChange={(v) => patch(line.key, { debit: v, credit: v ? null : line.credit })} />}</Field>
          <Field label="Credit">{(id) => <MoneyInput id={id} value={line.credit} onChange={(v) => patch(line.key, { credit: v, debit: v ? null : line.debit })} />}</Field>
          <Button variant="ghost" size="icon" aria-label={`Remove line ${i + 1}`} disabled={lines.length <= 2} onClick={() => setLines(lines.filter((l) => l.key !== line.key))}>
            <Trash size={18} />
          </Button>
        </fieldset>
      ))}
      <Button variant="link" className="self-start px-0" onClick={() => setLines([...lines, emptyLine()])}>
        <Plus size={16} weight="bold" /> Add a line
      </Button>
    </FormSheet>
  )
}
