// The lines of a document form: inline on desktop, a row and an editor sheet on phones.
import { Plus, Trash } from '@phosphor-icons/react'
import { useState } from 'react'
import { BottomSheet, Field, Money, MoneyInput, PickerField, type PickerOption } from '@/components/kit'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api } from '@/lib/api'
import { formatRp } from '@/lib/format'
import { useSession } from '@/lib/session'
import type { Account } from '@/lib/types'
import { useIsMobile } from '@/lib/utils'
import { parseQuantity, totals } from './money-math'

export interface LineState {
  key: string
  productId?: string
  productName?: string
  description: string
  quantity: string
  unitPrice: number | null
  categoryId?: string
  taxRate: number
}

interface ProductOption extends PickerOption {
  price: number | null
  salesAccountCode: string | null
}
interface Product {
  id: string
  name: string
  unit: string | null
  sellingPrice: number | null
  salesAccountCode: string | null
}

export const lineKey = () => Math.random().toString(36).slice(2)
export const lineAmount = (l: LineState) => totals([{ quantity: parseQuantity(l.quantity) || 0, unitPrice: l.unitPrice ?? 0, taxRate: 0 }]).subtotal

interface Props {
  lines: LineState[]
  onChange: (lines: LineState[]) => void
  errors: Record<string, string>
  /** Categories to choose from. Undefined when the user cannot see them. */
  categories?: Account[]
  bill?: boolean
  newLine: () => LineState
}

function LineFields({ line, patch, errors, categories, bill }: { line: LineState; patch: (next: Partial<LineState>) => void } & Pick<Props, 'errors' | 'categories' | 'bill'>) {
  const { can } = useSession()
  const category = categories?.find((c) => c.id === line.categoryId)
  const error = (field: string) => errors[`${line.key}.${field}`]

  const loadProducts = async (q: string): Promise<ProductOption[]> => {
    const page = await api<{ items: Product[] }>(`/api/products?active=true&size=30&search=${encodeURIComponent(q)}`)
    return page.items.map((p) => ({
      id: p.id,
      label: p.name,
      hint: !bill && p.sellingPrice ? formatRp(p.sellingPrice) : undefined,
      price: p.sellingPrice,
      salesAccountCode: p.salesAccountCode,
    }))
  }
  const pickProduct = (option: PickerOption) => {
    const product = option as ProductOption
    const income = !bill ? categories?.find((c) => c.code === product.salesAccountCode) : undefined
    patch({
      productId: product.id,
      productName: product.label,
      description: !line.description || line.description === line.productName ? product.label : line.description,
      ...(!bill && product.price ? { unitPrice: product.price } : {}),
      ...(income ? { categoryId: income.id } : {}),
    })
  }

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-[minmax(0,1fr)_5rem_10rem]">
      {can('PRODUCT_VIEW') && (
        <Field label="Product (optional)" className="col-span-2 md:col-span-3">
          {(id) => (
            <PickerField
              id={id}
              title="Product"
              placeholder="Choose a product, or type below"
              queryKey={['products', bill ? 'bill' : 'sales']}
              load={loadProducts}
              value={line.productId ? { id: line.productId, label: line.productName ?? 'Product' } : null}
              onChange={pickProduct}
            />
          )}
        </Field>
      )}
      <Field label="Description" error={error('description')} className="col-span-2 md:col-span-3">
        {(id) => <Input id={id} value={line.description} onChange={(e) => patch({ description: e.target.value })} aria-invalid={!!error('description')} />}
      </Field>
      {categories && (
        <Field label={bill ? 'Expense category' : 'Income category'} error={error('category')} className="col-span-2 md:col-span-1">
          {(id) => (
            <PickerField
              id={id}
              title={bill ? 'Expense category' : 'Income category'}
              queryKey={[bill ? 'expense-lines' : 'income-lines']}
              invalid={!!error('category')}
              value={category ? { id: category.id, label: category.name } : null}
              onChange={(o) => patch({ categoryId: o.id })}
              load={async (q) => categories.filter((c) => c.name.toLowerCase().includes(q.toLowerCase())).map((c) => ({ id: c.id, label: c.name }))}
            />
          )}
        </Field>
      )}
      <Field label="Quantity" error={error('quantity')} className={categories ? '' : 'md:col-start-2'}>
        {(id) => <Input id={id} inputMode="decimal" value={line.quantity} onChange={(e) => patch({ quantity: e.target.value })} aria-invalid={!!error('quantity')} className="num text-right" />}
      </Field>
      <Field label="Price" error={error('price')}>
        {(id) => <MoneyInput id={id} value={line.unitPrice} onChange={(unitPrice) => patch({ unitPrice })} aria-invalid={!!error('price')} className="text-right" />}
      </Field>
    </div>
  )
}

export function Lines({ lines, onChange, errors, categories, bill, newLine }: Props) {
  const mobile = useIsMobile()
  const [editing, setEditing] = useState<string | null>(null)
  const patch = (key: string) => (next: Partial<LineState>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...next } : l)))
  const remove = (key: string) => {
    onChange(lines.filter((l) => l.key !== key))
    setEditing(null)
  }
  const add = () => {
    const line = newLine()
    onChange([...lines, line])
    if (mobile) setEditing(line.key)
  }
  const current = lines.find((l) => l.key === editing)

  return (
    <div>
      <h3 className="text-section">Lines</h3>
      {errors.lines && (
        <p role="alert" className="text-caption text-bad">
          {errors.lines}
        </p>
      )}
      <ul className="divide-y divide-line">
        {lines.map((line, i) =>
          mobile ? (
            <li key={line.key}>
              <button type="button" onClick={() => setEditing(line.key)} className="press-row flex min-h-14 w-full items-center gap-3 py-2 text-left">
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-row ${line.description ? '' : 'text-muted'}`}>{line.description || 'New line'}</span>
                  <span className="num block text-caption text-muted">
                    {line.quantity || 0} × {formatRp(line.unitPrice ?? 0)}
                  </span>
                  {Object.keys(errors).some((k) => k.startsWith(`${line.key}.`)) && <span className="block text-caption text-bad">Complete this line.</span>}
                </span>
                <Money value={lineAmount(line)} />
              </button>
            </li>
          ) : (
            <li key={line.key} className="py-3">
              <LineFields line={line} patch={patch(line.key)} errors={errors} categories={categories} bill={bill} />
              <div className="mt-2 flex items-center justify-end gap-3">
                {lines.length > 1 && (
                  <Button variant="ghost" size="sm" className="mr-auto -ml-3 text-muted" aria-label={`Remove line ${i + 1}`} onClick={() => remove(line.key)}>
                    <Trash size={16} /> Remove line
                  </Button>
                )}
                <span className="text-muted">Line total</span>
                <Money value={lineAmount(line)} className="font-semibold" />
              </div>
            </li>
          ),
        )}
      </ul>
      <Button variant="link" className="px-0" onClick={add}>
        <Plus size={16} weight="bold" /> Add line
      </Button>
      {mobile && (
        <BottomSheet
          open={!!current}
          onOpenChange={(o) => !o && setEditing(null)}
          title="Line"
          tall
          footer={
            <div className="flex flex-col gap-1">
              <div className="mb-1 flex justify-between text-section">
                <span>Line total</span>
                <Money value={current ? lineAmount(current) : 0} />
              </div>
              <Button size="lg" onClick={() => setEditing(null)}>
                Done
              </Button>
              {lines.length > 1 && current && (
                <Button variant="link" className="text-bad" onClick={() => remove(current.key)}>
                  Remove line
                </Button>
              )}
            </div>
          }
        >
          {current && (
            <div className="py-2">
              <LineFields line={current} patch={patch(current.key)} errors={errors} categories={categories} bill={bill} />
            </div>
          )}
        </BottomSheet>
      )}
    </div>
  )
}
