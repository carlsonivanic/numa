# Numa web

React app for Numa. Read `../docs/numa/SPEC.md`, `DESIGN.md`, `CONTRACT.md` first.

## Run

```bash
pnpm install
pnpm dev                 # :3181 on 0.0.0.0, proxies non-app paths to the backend on :3180
VITE_MOCK=1 pnpm dev     # no backend: session + Home with sample data (password "wrong" fails, user "mfa" asks a code)
pnpm typecheck && pnpm lint && pnpm test && pnpm build
pnpm icons               # PWA icons from src/components/brand/mark.ts
node scripts/shots.mjs [--full] /sales "/preferences/kit@@Money out"   # PNGs in /tmp/numa-shots
```

Kit gallery (dev only): `/preferences/kit`.

Production: serve `dist/` with `index.html` fallback for the paths in `spa-routes.json` only, redirect
GET `/login` and `/mfa-verify` to `/signin`, send everything else to the backend.

## Folders

- `src/features/<name>/`: your feature. Edit only this. `routes.tsx` exports `routes` (lazy pages; `handle.perm` gates them).
- `src/components/kit/`: shared pieces (`@/components/kit`; charts from `@/components/kit/charts`). Reuse before writing.
- `src/components/{ui,shell,brand}`, `src/lib`: foundation. Colours and type are tokens in `src/index.css`; no raw hex.

## Rules of thumb

- Data: `useQuery` + `api<T>('/api/numa/…')`. `ApiError.message` is safe to show; `fieldErrors` go under fields.
- Tools (`/preferences/tools`): server pages, listed in `features/preferences/tools-data.ts`. A new page goes into one of the ten groups (`one`, or a page of a `family`).
- Permissions: `const { can } = useSession()`; hide what the user cannot do.
- New menu: actions open `/money?new=in|out|transfer|journal`, `/sales?new=quote|invoice`, `/purchases?new=bill`,
  `…?new=customer|vendor`. Your page reads `new` and opens its FormSheet.
- Search: a new page, form or tool needs an entry with English and Indonesian names in `features/search/catalog.ts` or `preferences/tools-data.ts`.

## DataList + DetailPanel

```tsx
const detail = useDetailParam('invoice')        // ?invoice=<id>: back closes, link can be shared
const list = usePagedList<SalesRow>(['sales'], '/api/numa/sales')
const columns: Column<SalesRow>[] = [           // slot = place in the phone row; no slot = desktop only
  { key: 'client', header: 'Customer', slot: 'title', cell: (r) => r.clientName },
  { key: 'total', header: 'Amount', slot: 'value', align: 'right', cell: (r) => <Money value={r.total} /> },
]
<DataList label="Invoices" {...list} columns={columns} rowKey={(r) => r.id}
  selectedKey={detail.id} onRowClick={(r) => detail.open(r.id)} empty={<EmptyState title="No invoices yet" />} />
<DetailPanel param="invoice" title="Invoice">{(id) => <InvoiceDetail id={id} />}</DetailPanel>
```

## FormSheet + PickerField

```tsx
const { key, renew } = useIdempotencyKey()
<FormSheet open={open} onOpenChange={setOpen} title="Money out" dirty={dirty} busy={save.isPending}
  error={save.error?.message} onSubmit={() => save.mutate()}>
  <Field label="Amount" error={errors.amount}>{(id) => <MoneyInput id={id} big value={amount} onChange={setAmount} />}</Field>
  <Field label="Category">{(id) => (
    <PickerField id={id} title="Category" queryKey={['categories']} value={category} onChange={setCategory}
      load={async (q) => (await api<Account[]>('/api/numa/accounts')).filter(…).map((a) => ({ id: a.id, label: a.name }))}
      createLabel="New category" onCreate={openCreate} />)}
  </Field>
</FormSheet>
```
