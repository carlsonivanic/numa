import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { DateField, Field, FormSheet, MoneyInput } from '@/components/kit'
import { Input, fieldStyles } from '@/components/ui/input'
import { api, ApiError, useIdempotencyKey } from '@/lib/api'
import { formatRp } from '@/lib/format'
import { cn } from '@/lib/utils'
import { type Doc, docApi, today, useAccounts, usable, useRefresh } from './data'
import { paymentSentence } from './money-math'

const LAST_ACCOUNT = 'numa-pay-account'

/** Money received for an invoice, or paid for a bill. */
export function PaymentSheet({ open, onOpenChange, doc }: { open: boolean; onOpenChange: (open: boolean) => void; doc: Doc }) {
  const invoice = doc.kind === 'invoice'
  const refresh = useRefresh()
  const { key, renew } = useIdempotencyKey()
  const accounts = useAccounts()
  const cash = usable(accounts.data ?? []).filter((a) => a.isCashBank)
  const [amount, setAmount] = useState<number | null>(doc.balance)
  const [picked, setPicked] = useState(() => localStorage.getItem(LAST_ACCOUNT) ?? '')
  const [date, setDate] = useState(today)
  const [inBooks, setInBooks] = useState(false)
  const [withheld, setWithheld] = useState<number | null>(null)
  const [reference, setReference] = useState('')
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({})
  const [tried, setTried] = useState(false)
  const account = cash.find((a) => a.id === picked) ?? cash[0]
  const tax = invoice ? (withheld ?? 0) : 0

  const save = useMutation({
    mutationFn: () =>
      api(`${docApi(doc.kind, doc.id)}/payments`, {
        method: 'POST',
        idempotencyKey: key,
        body: {
          date,
          amount,
          accountId: inBooks ? undefined : account?.id,
          alreadyInBooks: inBooks,
          method: 'TRANSFER',
          pph23Withheld: tax || undefined,
          reference: reference.trim() || undefined,
        },
      }),
    onSuccess: async () => {
      if (account) localStorage.setItem(LAST_ACCOUNT, account.id)
      renew()
      await refresh()
      toast.success('Payment recorded')
      onOpenChange(false)
    },
    onError: (e) => e instanceof ApiError && setServerErrors(e.fieldErrors),
  })

  const problems = () => {
    const next: Record<string, string> = {}
    if (!amount) next.amount = 'Enter the amount.'
    else if (amount > doc.balance) next.amount = `The most you can record is ${formatRp(doc.balance)}.`
    if (tax > (amount ?? 0)) next.pph23Withheld = 'The tax cannot be more than the amount.'
    if (!inBooks && !account) next.accountId = 'Choose an account.'
    if (!date) next.date = 'Choose a date.'
    return next
  }
  const errors: Record<string, string> = { ...serverErrors, ...(tried ? problems() : {}) }
  const submit = () => {
    setTried(true)
    setServerErrors({})
    if (Object.keys(problems()).length === 0) save.mutate()
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Record payment"
      amounts
      submitLabel="Record payment"
      onSubmit={submit}
      busy={save.isPending}
      error={save.error?.message}
      dirty={!save.isSuccess && (amount !== doc.balance || reference !== '' || withheld !== null)}
    >
      <Field label="Amount" error={errors.amount} hint={`Open: ${formatRp(doc.balance)}`}>
        {(id) => <MoneyInput id={id} big value={amount} onChange={setAmount} aria-invalid={!!errors.amount} />}
      </Field>
      {!inBooks && (
        <Field label={invoice ? 'Money went to' : 'Paid from'} error={errors.accountId ?? accounts.error?.message}>
          {(id) => (
            <select id={id} value={account?.id ?? ''} onChange={(e) => setPicked(e.target.value)} className={fieldStyles}>
              {cash.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
      <Field label="Date" error={errors.date}>
        {(id) => <DateField id={id} value={date} onChange={setDate} max={today()} />}
      </Field>
      <label className="flex min-h-11 items-start gap-3">
        <input type="checkbox" checked={inBooks} onChange={(e) => setInBooks(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-primary" />
        <span>
          Already in the books
          <span className="block text-caption text-muted">Use this if a bank import already recorded the money.</span>
        </span>
      </label>
      {!!amount && amount <= doc.balance && (
        <p aria-live="polite" className={cn('rounded-md bg-primary-soft px-3 py-2.5 text-ink')}>
          {paymentSentence({
            kind: invoice ? 'invoice' : 'bill',
            amount,
            withheld: Math.min(tax, amount),
            balance: doc.balance,
            account: account?.name,
            inBooks,
            money: formatRp,
          })}
        </p>
      )}
      <details>
        <summary className="flex min-h-9 cursor-pointer items-center font-medium text-primary">
          {invoice ? 'Tax withheld and reference' : 'Reference'}
        </summary>
        <div className="flex flex-col gap-4 pt-2">
          {invoice && (
            <Field label="Tax withheld by the customer (PPh 23)" error={errors.pph23Withheld} hint="This part is included in the amount above.">
              {(id) => <MoneyInput id={id} value={withheld} onChange={setWithheld} />}
            </Field>
          )}
          <Field label="Reference">{(id) => <Input id={id} value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100} />}</Field>
        </div>
      </details>
    </FormSheet>
  )
}
