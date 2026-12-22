import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Field, FormSheet, MoneyInput, PickerField } from '@/components/kit'
import { fieldStyles, Input, Textarea } from '@/components/ui/input'
import { useAccounts, usable, useRefresh } from '@/features/sales/shared/data'
import { api, ApiError } from '@/lib/api'
import { type Category, formatQty, parseQty, type Product, useCategories, useProducts } from './data'

const ACCOUNT_FIELDS = [
  { key: 'salesAccountCode', label: 'Sales account', type: 'REVENUE' },
  { key: 'inventoryAccountCode', label: 'Stock account', type: 'ASSET' },
  { key: 'cogsAccountCode', label: 'Cost account', type: 'EXPENSE' },
] as const
type AccountKey = (typeof ACCOUNT_FIELDS)[number]['key']

/** The accounts most products (of this category, else of all) use. */
function usualAccounts(products: Product[], categoryId: string) {
  const same = products.filter((p) => p.categoryId === categoryId && p.salesAccountCode)
  const from = same.length ? same : products.filter((p) => p.salesAccountCode)
  const top = (key: AccountKey) => {
    const count = new Map<string, number>()
    for (const p of from) if (p[key]) count.set(p[key], (count.get(p[key]) ?? 0) + 1)
    return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
  }
  return { salesAccountCode: top('salesAccountCode'), inventoryAccountCode: top('inventoryAccountCode'), cogsAccountCode: top('cogsAccountCode') }
}

export function ProductForm({
  open,
  onClose,
  product,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  product?: Product
  onSaved: (saved: Product) => void
}) {
  const products = useProducts()
  const categories = useCategories()
  const accounts = useAccounts()
  const refresh = useRefresh()
  const [initial] = useState(() => ({
    name: product?.name ?? '',
    unit: product?.unit ?? 'pcs',
    code: product?.code ?? `P-${Date.now().toString(36).toUpperCase()}`,
    categoryId: product?.categoryId ?? '',
    minimum: product?.minimumStock ? formatQty(product.minimumStock) : '',
    description: product?.description ?? '',
  }))
  const [form, setForm] = useState(initial)
  const [price, setPrice] = useState<number | null>(product?.sellingPrice ?? null)
  // null = not touched: follow the category.
  const [picked, setPicked] = useState<Partial<Record<AccountKey, string>>>({})
  const [newCategory, setNewCategory] = useState<string | null>(null)
  const [tried, setTried] = useState(false)
  const set = (key: keyof typeof initial) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const defaults = product ?? usualAccounts(products.data ?? [], form.categoryId)
  const account = (key: AccountKey) => picked[key] ?? defaults[key] ?? ''
  const category = categories.data?.find((c) => c.id === form.categoryId)

  const createCategory = useMutation({
    mutationFn: (name: string) =>
      api<Category>('/api/products/categories', { method: 'POST', body: { code: `C-${Date.now().toString(36).toUpperCase()}`, name } }),
    onSuccess: async (saved) => {
      await refresh()
      setForm((f) => ({ ...f, categoryId: saved.id }))
      setNewCategory(null)
    },
    onError: (e) => toast.error(e.message),
  })

  const save = useMutation({
    mutationFn: () => {
      const { minimum, categoryId, ...rest } = form
      return api<Product>(product ? `/api/products/${product.id}` : '/api/products', {
        method: product ? 'PUT' : 'POST',
        // PUT replaces every field: start from the record.
        body: {
          ...product,
          ...rest,
          name: rest.name.trim(),
          categoryId: categoryId || null,
          categoryCode: null,
          sellingPrice: price,
          minimumStock: minimum ? parseQty(minimum) : 0,
          salesAccountCode: account('salesAccountCode') || null,
          inventoryAccountCode: account('inventoryAccountCode') || null,
          cogsAccountCode: account('cogsAccountCode') || null,
        },
      })
    },
    onSuccess: async (saved) => {
      await refresh()
      toast.success(product ? 'Saved' : 'Product added')
      onSaved(saved)
    },
  })

  const problems: Record<string, string> = {}
  if (!form.name.trim()) problems.name = 'Enter a name.'
  if (!form.unit.trim()) problems.unit = 'Enter a unit, for example pcs or kg.'
  if (!form.code.trim()) problems.code = 'Enter a code.'
  if (form.minimum && parseQty(form.minimum) === null) problems.minimum = 'Enter a number.'
  const errors: Record<string, string> = { ...(save.error instanceof ApiError ? save.error.fieldErrors : {}), ...(tried ? problems : {}) }

  return (
    <FormSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={product ? 'Edit product' : 'New product'}
      submitLabel={product ? 'Save' : 'Add product'}
      onSubmit={() => {
        setTried(true)
        if (Object.keys(problems).length === 0) save.mutate()
      }}
      busy={save.isPending}
      error={save.error?.message}
      dirty={!save.isSuccess && (JSON.stringify(form) !== JSON.stringify(initial) || price !== (product?.sellingPrice ?? null))}
    >
      <Field label="Name" error={errors.name}>
        {(id) => <Input id={id} value={form.name} onChange={set('name')} maxLength={200} aria-invalid={!!errors.name} />}
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Selling price">{(id) => <MoneyInput id={id} value={price} onChange={setPrice} />}</Field>
        <Field label="Unit" error={errors.unit}>
          {(id) => <Input id={id} value={form.unit} onChange={set('unit')} maxLength={20} autoCapitalize="none" aria-invalid={!!errors.unit} />}
        </Field>
      </div>
      <Field label="Category">
        {(id) => (
          <PickerField
            id={id}
            title="Category"
            placeholder="No category"
            queryKey={['product-category-pick', String(categories.data?.length ?? 0)]}
            value={category ? { id: category.id, label: category.name } : null}
            onChange={(o) => setForm((f) => ({ ...f, categoryId: o.id }))}
            load={async (q) => (categories.data ?? []).filter((c) => c.active && c.name.toLowerCase().includes(q.toLowerCase())).map((c) => ({ id: c.id, label: c.name }))}
            createLabel="New category"
            onCreate={setNewCategory}
          />
        )}
      </Field>
      {newCategory !== null && (
        <Field label="Name of the new category">
          {(id) => (
            <div className="flex gap-2">
              <Input id={id} autoFocus value={newCategory} onChange={(e) => setNewCategory(e.target.value)} maxLength={100} />
              <button
                type="button"
                disabled={!newCategory.trim() || createCategory.isPending}
                onClick={() => createCategory.mutate(newCategory.trim())}
                className="press shrink-0 rounded-md bg-primary-soft px-3 font-semibold text-primary disabled:opacity-45"
              >
                Add
              </button>
            </div>
          )}
        </Field>
      )}
      <Field label="Warn me when stock is below" error={errors.minimum}>
        {(id) => <Input id={id} inputMode="decimal" value={form.minimum} onChange={set('minimum')} aria-invalid={!!errors.minimum} />}
      </Field>
      <details>
        <summary className="flex min-h-9 cursor-pointer items-center font-medium text-primary">More details</summary>
        <div className="flex flex-col gap-4 pt-2">
          <Field label="Code" error={errors.code} hint={product ? undefined : 'Numa made this code. You can change it.'}>
            {(id) => <Input id={id} value={form.code} onChange={set('code')} maxLength={50} />}
          </Field>
          <Field label="Description">{(id) => <Textarea id={id} value={form.description} onChange={set('description')} maxLength={500} />}</Field>
        </div>
      </details>
      {accounts.data && (
        <details>
          <summary className="flex min-h-9 cursor-pointer items-center font-medium text-primary">Bookkeeping</summary>
          <div className="flex flex-col gap-4 pt-2">
            <p className="text-caption text-muted">Numa filled these from your other products. They decide where stock changes go in the books.</p>
            {ACCOUNT_FIELDS.map((f) => (
              <Field key={f.key} label={f.label}>
                {(id) => (
                  <select id={id} value={account(f.key)} onChange={(e) => setPicked((p) => ({ ...p, [f.key]: e.target.value }))} className={fieldStyles}>
                    <option value="">None</option>
                    {usable(accounts.data)
                      .filter((a) => a.type === f.type)
                      .map((a) => (
                        <option key={a.id} value={a.code}>
                          {a.code} {a.name}
                        </option>
                      ))}
                  </select>
                )}
              </Field>
            ))}
          </div>
        </details>
      )}
    </FormSheet>
  )
}
