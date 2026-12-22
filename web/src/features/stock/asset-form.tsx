import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { DateField, Field, FormSheet, MoneyInput } from '@/components/kit'
import { fieldStyles, Input, Textarea } from '@/components/ui/input'
import { today, useAccounts, usable, useRefresh } from '@/features/sales/shared/data'
import { api, ApiError } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { type Asset, type AssetCategory, bookError, CONDITION, METHOD } from './asset-data'

/** Register a new piece of equipment, or change one. */
export function AssetForm({ open, onClose, asset, onSaved }: { open: boolean; onClose: () => void; asset?: Asset; onSaved: (a: Asset) => void }) {
  const refresh = useRefresh()
  const accounts = useAccounts()
  const categories = useQuery({ queryKey: ['asset-categories'], queryFn: () => api<AssetCategory[]>('/api/fixed-assets/categories') })
  // The server keeps money and dates once a loss was recorded.
  const locked = !!asset && asset.depreciationPeriodsCompleted > 0
  const [initial] = useState(() => ({
    name: asset?.name ?? '',
    assetCode: asset?.assetCode ?? `EQ-${Date.now().toString(36).toUpperCase()}`,
    categoryId: asset?.categoryId ?? '',
    purchaseDate: asset?.purchaseDate ?? today(),
    description: asset?.description ?? '',
    supplier: asset?.supplier ?? '',
    invoiceNumber: asset?.invoiceNumber ?? '',
    serialNumber: asset?.serialNumber ?? '',
    location: asset?.location ?? '',
    brand: asset?.brand ?? '',
    model: asset?.model ?? '',
    custodian: asset?.custodian ?? '',
    condition: asset?.condition ?? '',
    notes: asset?.notes ?? '',
    depreciationMethod: asset?.depreciationMethod ?? '',
    usefulLifeMonths: asset?.usefulLifeMonths?.toString() ?? '',
    fundingAccountId: '',
  }))
  const [form, setForm] = useState(initial)
  const [cost, setCost] = useState<number | null>(asset?.purchaseCost ?? null)
  const [residual, setResidual] = useState<number | null>(asset?.residualValue ?? null)
  const [autoPost, setAutoPost] = useState(asset?.autoPost ?? false)
  const [tried, setTried] = useState(false)
  const set = (key: keyof typeof initial) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const paidFrom = usable(accounts.data ?? []).filter((a) => a.isCashBank || a.type === 'LIABILITY')
  const category = categories.data?.find((c) => c.id === form.categoryId)
  const funding = form.fundingAccountId || paidFrom.find((a) => a.isCashBank)?.id || ''

  const save = useMutation({
    mutationFn: () =>
      api<Asset>(asset ? `/api/fixed-assets/${asset.id}` : '/api/fixed-assets', {
        method: asset ? 'PUT' : 'POST',
        body: {
          ...form,
          condition: form.condition || null,
          depreciationMethod: form.depreciationMethod || null,
          usefulLifeMonths: form.usefulLifeMonths ? Number(form.usefulLifeMonths) : null,
          // Keeps a rate set on the full page; a new method or life takes the category's rate.
          depreciationRate: asset && form.depreciationMethod === asset.depreciationMethod ? asset.depreciationRate : null,
          depreciationStartDate: asset?.depreciationStartDate ?? null,
          purchaseCost: cost,
          residualValue: residual ?? 0,
          autoPost,
          fundingAccountId: asset ? null : funding,
        },
      }),
    onSuccess: async (saved) => {
      await refresh()
      toast.success(asset ? 'Saved' : 'Equipment added')
      onSaved(saved)
    },
  })

  const problems: Record<string, string> = {}
  if (!form.name.trim()) problems.name = 'Enter a name.'
  if (!form.categoryId) problems.categoryId = 'Choose a kind.'
  if (!cost) problems.cost = 'Enter what it cost.'
  if (!form.purchaseDate) problems.purchaseDate = 'Choose a date.'
  if (!asset && !funding) problems.funding = 'Choose an account.'
  if (form.usefulLifeMonths && !/^([1-9]\d?|[1-5]\d\d|600)$/.test(form.usefulLifeMonths)) problems.life = 'Enter 1 to 600 months.'
  const errors: Record<string, string> = { ...(save.error instanceof ApiError ? save.error.fieldErrors : {}), ...(tried ? problems : {}) }

  const text = (key: keyof typeof initial, label: string, max: number) => (
    <Field label={label}>{(id) => <Input id={id} value={form[key]} onChange={set(key)} maxLength={max} />}</Field>
  )

  return (
    <FormSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={asset ? 'Edit equipment' : 'New equipment'}
      submitLabel={asset ? 'Save' : 'Add equipment'}
      onSubmit={() => {
        setTried(true)
        if (Object.keys(problems).length === 0) save.mutate()
      }}
      busy={save.isPending}
      error={bookError(save.error?.message) ?? categories.error?.message}
      dirty={!save.isSuccess && (JSON.stringify(form) !== JSON.stringify(initial) || cost !== (asset?.purchaseCost ?? null))}
    >
      <Field label="Name" error={errors.name}>
        {(id) => <Input id={id} value={form.name} onChange={set('name')} maxLength={255} aria-invalid={!!errors.name} />}
      </Field>
      {locked ? (
        <p className="rounded-md bg-subtle px-3 py-2.5 text-caption">
          A loss of value is already in the books. You can change only the name, notes and where it is.
        </p>
      ) : (
        <>
          <Field
            label="Kind"
            error={errors.categoryId}
            hint={category ? `Loses its value over ${Math.round((category.usefulLifeMonths / 12) * 10) / 10} years.` : undefined}
          >
            {(id) => (
              <select id={id} value={form.categoryId} onChange={set('categoryId')} className={fieldStyles} aria-invalid={!!errors.categoryId}>
                <option value="">Choose</option>
                {categories.data?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="What it cost" error={errors.cost}>
              {(id) => <MoneyInput id={id} value={cost} onChange={setCost} aria-invalid={!!errors.cost} />}
            </Field>
            <Field label="Date you bought it" error={errors.purchaseDate}>
              {(id) => <DateField id={id} value={form.purchaseDate} onChange={(v) => setForm((f) => ({ ...f, purchaseDate: v }))} max={today()} />}
            </Field>
          </div>
          {!asset && (
            <Field label="Paid from" error={errors.funding} hint="Numa makes a draft book entry. Save it to the books after this.">
              {(id) => (
                <select id={id} value={funding} onChange={set('fundingAccountId')} className={fieldStyles}>
                  {paidFrom.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          )}
          {!asset && (
            <p className="text-caption text-muted">
              Is the purchase already in the books? <a className="font-medium text-primary" href="/assets/new">Use the full page</a>.
            </p>
          )}
        </>
      )}
      <details>
        <summary className="flex min-h-9 cursor-pointer items-center font-medium text-primary">Where it is and more</summary>
        <div className="flex flex-col gap-4 pt-2">
          {text('custodian', 'Who has it', 150)}
          {text('location', 'Where it is', 100)}
          <Field label="Condition">
            {(id) => (
              <select id={id} value={form.condition} onChange={set('condition')} className={fieldStyles}>
                <option value="">Not checked</option>
                {Object.entries(CONDITION).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {text('brand', 'Brand', 100)}
          {text('model', 'Model', 100)}
          {text('serialNumber', 'Serial number', 100)}
          {!locked && (
            <>
              {text('supplier', 'Bought from', 100)}
              {text('invoiceNumber', 'Invoice number', 100)}
              {text('assetCode', 'Code', 30)}
            </>
          )}
          <Field label="Notes">{(id) => <Textarea id={id} value={form.notes} onChange={set('notes')} />}</Field>
        </div>
      </details>
      {!locked && (
        <details>
          <summary className="flex min-h-9 cursor-pointer items-center font-medium text-primary">Loss of value</summary>
          <div className="flex flex-col gap-4 pt-2">
            <Field label="How it loses value">
              {(id) => (
                <select id={id} value={form.depreciationMethod} onChange={set('depreciationMethod')} className={fieldStyles}>
                  <option value="">Same as its kind</option>
                  {Object.entries(METHOD).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Months it lasts" error={errors.life} hint="Empty means the number of its kind.">
              {(id) => <Input id={id} inputMode="numeric" value={form.usefulLifeMonths} onChange={set('usefulLifeMonths')} />}
            </Field>
            <Field label="Value left at the end">{(id) => <MoneyInput id={id} value={residual} onChange={setResidual} />}</Field>
            <label className="flex min-h-11 items-center gap-3">
              <input type="checkbox" checked={autoPost} onChange={(e) => setAutoPost(e.target.checked)} className="size-5 accent-primary" />
              Save the monthly loss to the books without asking
            </label>
            {asset?.depreciationStartDate && <p className="text-caption text-muted">Started {formatDate(asset.depreciationStartDate)}.</p>}
          </div>
        </details>
      )}
    </FormSheet>
  )
}
