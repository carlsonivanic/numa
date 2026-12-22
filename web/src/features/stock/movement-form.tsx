import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { DateField, Field, FormSheet, MoneyInput, PickerField, Segmented } from '@/components/kit'
import { fieldStyles, Input } from '@/components/ui/input'
import { today, useAccounts, usable, useRefresh } from '@/features/sales/shared/data'
import { api, ApiError } from '@/lib/api'
import { formatRp } from '@/lib/format'
import { useSession } from '@/lib/session'
import { formatQty, type Movement, parseQty, useBalances, useProducts, useSaveToBooks } from './data'

export type MovementKind = 'in' | 'out' | 'count'
export const MOVEMENT_KINDS: { value: MovementKind; label: string; perm: string }[] = [
  { value: 'in', label: 'Stock in', perm: 'INVENTORY_PURCHASE' },
  { value: 'out', label: 'Stock out', perm: 'INVENTORY_SALE' },
  { value: 'count', label: 'Correct count', perm: 'INVENTORY_ADJUST' },
]

/** One form: bought, sold, or the counted number. */
export function MovementForm({
  open,
  onClose,
  initialKind,
  initialProductId,
}: {
  open: boolean
  onClose: () => void
  initialKind: MovementKind
  initialProductId?: string
}) {
  const { can } = useSession()
  const kinds = MOVEMENT_KINDS.filter((k) => can(k.perm))
  const [kind, setKind] = useState(initialKind)
  const [productId, setProductId] = useState(initialProductId ?? '')
  const [qty, setQty] = useState('')
  const [price, setPrice] = useState<number | null>(null)
  const [date, setDate] = useState(today)
  const [notes, setNotes] = useState('')
  const [reference, setReference] = useState('')
  const [money, setMoney] = useState('')
  const [tried, setTried] = useState(false)
  const products = useProducts()
  const balances = useBalances()
  const refresh = useRefresh()
  const books = useSaveToBooks()

  const product = products.data?.find((p) => p.id === productId)
  const balance = balances.data?.find((b) => b.productId === productId)
  const onHand = balance?.quantity ?? 0
  const amount = parseQty(qty)
  const difference = kind === 'count' && amount !== null ? Math.round((amount - onHand) * 1e4) / 1e4 : null
  // Each kind has its own usual price; typing replaces it.
  const usual = (kind === 'out' ? product?.sellingPrice : balance?.averageCost) || null
  const unit = price ?? (usual ? Math.round(usual) : null)
  const needsPrice = kind !== 'count' || (difference !== null && difference > 0)

  // The book entry of a purchase or sale needs a money account; only the app can say which.
  const accounts = useAccounts()
  const all = usable(accounts.data ?? [])
  const moneyChoices = all.filter((a) => a.isCashBank || (kind === 'in' && a.type === 'LIABILITY'))
  const asksMoney = kind !== 'count' && can('TRANSACTION_EDIT') && moneyChoices.length > 0
  const moneyId = moneyChoices.find((a) => a.id === money)?.id ?? moneyChoices.find((a) => a.isCashBank)?.id ?? ''
  const idOf = (code?: string | null) => all.find((a) => a.code === code)?.id

  const save = useMutation({
    mutationFn: async () => {
      const count = kind === 'count'
      const up = (difference ?? 0) > 0
      const saved = await api<Movement>(`/api/inventory/${count ? 'adjustments' : kind === 'in' ? 'purchases' : 'sales'}`, {
        method: 'POST',
        body: {
          productId,
          date,
          quantity: count ? Math.abs(difference!) : amount,
          unitCost: kind === 'in' || (count && up) ? unit : undefined,
          unitPrice: kind === 'out' ? unit : undefined,
          direction: count ? (up ? 'IN' : 'OUT') : undefined,
          referenceNumber: reference.trim() || undefined,
          notes: notes.trim() || (count ? 'Stock count' : undefined),
        },
      })
      if (asksMoney && saved.journalTransactionId) {
        // Replaces every account of the entry, so send the product's accounts too.
        const slots = {
          BANK: moneyId,
          PERSEDIAAN: idOf(product?.inventoryAccountCode),
          HPP: idOf(product?.cogsAccountCode),
          PENJUALAN: idOf(product?.salesAccountCode),
        }
        await api(`/api/transactions/${saved.journalTransactionId}`, {
          method: 'PUT',
          body: { accountSlots: Object.fromEntries(Object.entries(slots).filter(([, id]) => id)) },
          // The stock change is saved already; a retry here would record it twice.
        }).catch(() => toast.error('The money account was not saved. Open the book entry to set it.'))
      }
      return saved
    },
    onSuccess: async (saved) => {
      await refresh()
      const draft = saved.journalStatus === 'DRAFT' && saved.journalTransactionId
      toast.success(draft ? 'Stock saved. The book entry is a draft.' : 'Stock saved', {
        action: draft && books.can ? { label: 'Save to books', onClick: () => void books.save(saved.journalTransactionId!) } : undefined,
        duration: draft ? 10_000 : undefined,
      })
      onClose()
    },
  })

  const problems: Record<string, string> = {}
  if (!product) problems.product = 'Choose a product.'
  if (amount === null) problems.qty = kind === 'count' ? 'Enter the number you counted.' : 'Enter a quantity.'
  else if (kind !== 'count' && amount === 0) problems.qty = 'The quantity must be more than 0.'
  else if (kind === 'out' && product && amount > onHand) problems.qty = `You have only ${formatQty(onHand, product.unit)}.`
  else if (difference === 0) problems.qty = 'The count is the same. There is nothing to correct.'
  if (needsPrice && !unit) problems.price = 'Enter the price of one.'
  if (!date) problems.date = 'Choose a date.'
  const errors = tried ? problems : {}
  const fieldErrors = save.error instanceof ApiError ? save.error.fieldErrors : {}

  const submit = () => {
    setTried(true)
    if (Object.keys(problems).length === 0) save.mutate()
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Change stock"
      submitLabel={kind === 'count' ? 'Save count' : kind === 'in' ? 'Add stock' : 'Remove stock'}
      onSubmit={submit}
      busy={save.isPending}
      error={save.error?.message}
      dirty={!save.isSuccess && (qty !== '' || notes !== '' || reference !== '')}
    >
      <Segmented
        label="What happened"
        options={kinds}
        value={kind}
        onChange={(k) => {
          setKind(k)
          setPrice(null)
          setTried(false)
          save.reset()
        }}
      />
      <Field label="Product" error={errors.product}>
        {(id) => (
          <PickerField
            id={id}
            title="Product"
            queryKey={['stock-products']}
            invalid={!!errors.product}
            value={product ? { id: product.id, label: product.name } : null}
            onChange={(o) => {
              setProductId(o.id)
              setPrice(null)
            }}
            load={async (q) =>
              (products.data ?? [])
                .filter((p) => p.active && p.trackInventory && `${p.name} ${p.code}`.toLowerCase().includes(q.toLowerCase()))
                .slice(0, 50)
                .map((p) => ({ id: p.id, label: p.name, hint: formatQty(balances.data?.find((b) => b.productId === p.id)?.quantity ?? 0, p.unit) }))
            }
          />
        )}
      </Field>
      <Field
        label={kind === 'count' ? 'How many did you count?' : `Quantity${product ? ` (${product.unit})` : ''}`}
        error={errors.qty ?? fieldErrors.quantity}
        hint={product ? `You have ${formatQty(onHand, product.unit)} now.` : undefined}
      >
        {(id) => <Input id={id} inputMode="decimal" autoComplete="off" value={qty} onChange={(e) => setQty(e.target.value)} aria-invalid={!!errors.qty} />}
      </Field>
      {difference !== null && difference !== 0 && product && (
        <p aria-live="polite" className="rounded-md bg-primary-soft px-3 py-2.5">
          {difference > 0 ? 'Numa adds' : 'Numa removes'} {formatQty(Math.abs(difference), product.unit)}.
        </p>
      )}
      {needsPrice && (
        <Field
          label={kind === 'out' ? 'Selling price of one' : 'Cost of one'}
          error={errors.price}
          hint={amount && unit && kind !== 'count' ? `Total ${formatRp(amount * unit)}` : undefined}
        >
          {(id) => <MoneyInput id={id} value={unit} onChange={(v) => setPrice(v ?? 0)} aria-invalid={!!errors.price} />}
        </Field>
      )}
      {asksMoney && (
        <Field label={kind === 'in' ? 'Paid from' : 'Money went to'}>
          {(id) => (
            <select id={id} value={moneyId} onChange={(e) => setMoney(e.target.value)} className={fieldStyles}>
              {moneyChoices.map((a) => (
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
      <Field label={kind === 'count' ? 'Reason' : 'Note'}>
        {(id) => <Input id={id} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={kind === 'count' ? 'Stock count' : ''} maxLength={255} />}
      </Field>
      <details>
        <summary className="flex min-h-9 cursor-pointer items-center font-medium text-primary">Reference</summary>
        <Field label="Receipt or order number" className="pt-2">
          {(id) => <Input id={id} value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100} />}
        </Field>
      </details>
    </FormSheet>
  )
}
