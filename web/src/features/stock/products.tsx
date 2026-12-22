import { Package, Plus } from '@phosphor-icons/react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { type Column, DataList, DetailPanel, EmptyState, Field, Money, PageHeader, SearchField, useDetailParam } from '@/components/kit'
import { Button } from '@/components/ui/button'
import { fieldStyles } from '@/components/ui/input'
import { useOpenKey } from '@/features/sales/shared/data'
import { formatRp } from '@/lib/format'
import { useSession } from '@/lib/session'
import { formatQty, type Product, STOCK_TABS, useBalances, useCategories, useProducts } from './data'
import { MoreMenu, STOCK_LINKS } from './more-menu'
import { ProductDetail } from './product'
import { ProductForm } from './product-form'

type Row = Product & { quantity: number; value: number; low: boolean }

export default function Products() {
  const { can } = useSession()
  const detail = useDetailParam('product')
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [state, setState] = useState<'active' | 'inactive' | 'all'>('active')
  const [inStock, setInStock] = useState(false)
  const products = useProducts()
  const balances = useBalances()
  const categories = useCategories()

  const formOpen = params.get('new') === 'product' && can('PRODUCT_CREATE')
  const formKey = useOpenKey(formOpen)
  const close = () => setParams({}, { replace: true })

  const stock = new Map(balances.data?.map((b) => [b.productId, b]))
  const needle = search.trim().toLowerCase()
  const rows: Row[] = (products.data ?? [])
    .map((p) => ({ ...p, quantity: stock.get(p.id)?.quantity ?? 0, value: stock.get(p.id)?.totalValue ?? 0, low: !!stock.get(p.id)?.belowMinimum }))
    .filter(
      (p) =>
        `${p.name} ${p.code}`.toLowerCase().includes(needle) &&
        (!category || p.categoryId === category) &&
        (state === 'all' || p.active === (state === 'active')) &&
        (!inStock || p.quantity > 0),
    )
    .sort((a, b) => a.name.localeCompare(b.name))
  const total = balances.data?.reduce((sum, b) => sum + b.totalValue, 0)
  const filterCount = [!!category, state !== 'active', inStock].filter(Boolean).length

  const columns: Column<Row>[] = [
    { key: 'name', header: 'Product', slot: 'title', cell: (r) => <span className="font-medium" title={r.name}>{r.name}</span> },
    {
      key: 'category',
      header: 'Category',
      cell: (r) => <span className="text-muted">{r.categoryName}</span>,
      className: 'max-lg:hidden [html[data-panel]_&]:hidden',
    },
    {
      key: 'quantity',
      header: 'On hand',
      slot: 'meta',
      align: 'right',
      cell: (r) => (
        <span className={r.low ? 'num text-warn' : 'num'}>
          {!r.active && <span className="text-muted">{r.trackInventory ? 'Inactive, ' : 'Inactive'}</span>}
          {r.trackInventory ? formatQty(r.quantity, r.unit) : r.active && <span className="text-muted">—</span>}
          {r.low && ', low'}
        </span>
      ),
    },
    {
      key: 'price',
      header: 'Price',
      align: 'right',
      cell: (r) => (r.sellingPrice == null ? <span className="text-muted">Not set</span> : formatRp(r.sellingPrice)),
      className: '[html[data-panel]_&]:max-2xl:hidden',
    },
    { key: 'value', header: 'Value', slot: 'value', align: 'right', cell: (r) => (r.trackInventory ? <Money value={r.value} muted={r.value === 0} /> : <span className="text-muted">—</span>) },
  ]

  const addButton = can('PRODUCT_CREATE') && (
    <Button variant="soft" onClick={() => setParams({ new: 'product' }, { replace: true })}>
      <Plus size={16} weight="bold" /> New product
    </Button>
  )

  return (
    <>
      <PageHeader
        title="Stock"
        tabs={STOCK_TABS}
        actions={
          <>
            <MoreMenu links={STOCK_LINKS} />
            {addButton}
          </>
        }
      />
      {total !== undefined && total > 0 && (
        <p className="mb-3 px-1 text-muted">
          Your stock is worth <Money value={total} className="font-semibold text-ink" />
        </p>
      )}
      <SearchField
        value={search}
        onChange={setSearch}
        placeholder="Search products"
        className="mb-3"
        filterCount={filterCount}
        onClearFilters={() => {
          setCategory('')
          setState('active')
          setInStock(false)
        }}
        filters={
          <>
            <Field label="Category">
              {(id) => (
                <select id={id} value={category} onChange={(e) => setCategory(e.target.value)} className={fieldStyles}>
                  <option value="">Any</option>
                  {categories.data?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Show">
              {(id) => (
                <select id={id} value={state} onChange={(e) => setState(e.target.value as typeof state)} className={fieldStyles}>
                  <option value="active">Active products</option>
                  <option value="inactive">Inactive products</option>
                  <option value="all">All products</option>
                </select>
              )}
            </Field>
            <label className="flex min-h-11 items-center gap-2 md:min-h-8">
              <input type="checkbox" checked={inStock} onChange={(e) => setInStock(e.target.checked)} className="size-4 accent-primary" />
              In stock only
            </label>
          </>
        }
      />
      <DataList
        label="Products"
        columns={columns}
        rows={rows}
        loading={products.isPending || balances.isPending}
        error={products.error?.message ?? balances.error?.message}
        onRetry={() => {
          void products.refetch()
          void balances.refetch()
        }}
        rowKey={(r) => r.id}
        selectedKey={detail.id}
        onRowClick={(r) => detail.open(r.id)}
        empty={
          needle || filterCount ? (
            <EmptyState title="Nothing matches" body="Try another word or clear the filters." />
          ) : (
            <EmptyState icon={Package} title="No products yet" body="Add the things you buy and sell to see how many you have." action={addButton} />
          )
        }
      />
      <DetailPanel param="product" title="Product">
        {(id) => <ProductDetail key={id} id={id} onDeleted={detail.close} />}
      </DetailPanel>
      {formKey > 0 && (
        <ProductForm
          key={formKey}
          open={formOpen}
          onClose={close}
          onSaved={(saved) => setParams({ product: saved.id }, { replace: true })}
        />
      )}
    </>
  )
}
