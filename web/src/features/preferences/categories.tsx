import { useMutation, useQuery } from '@tanstack/react-query'
import { CaretDown, CaretRight, Plus } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import {
  ConfirmDialog, DetailPanel, ErrorState, Field, FormSheet, Group, KeyValue, ListRow, PickerField, SearchField, Segmented, SkeletonRows,
  StatusDot, useDetailParam,
} from '@/components/kit'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { useAccounts, useOpenKey, useRefresh } from '@/features/sales/shared/data'
import { api, ApiError, postForm } from '@/lib/api'
import { useSession } from '@/lib/session'
import type { Account, AccountType } from '@/lib/types'
import { nextCode } from './code'

type Tab = 'income' | 'expense' | 'accounts'
const TABS: { value: Tab; label: string; types: AccountType[] }[] = [
  { value: 'income', label: 'Income', types: ['REVENUE'] },
  { value: 'expense', label: 'Expenses', types: ['EXPENSE'] },
  { value: 'accounts', label: 'Accounts', types: ['ASSET', 'LIABILITY', 'EQUITY'] },
]

/** "ASET LANCAR" is data: show it, only in normal case. */
const groupName = (name: string) => (name === name.toUpperCase() ? name.toLowerCase().replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()) : name)

function AddForm({ accounts, types, open, onClose, onSaved }: { accounts: Account[]; types: AccountType[]; open: boolean; onClose: () => void; onSaved: (id: string) => void }) {
  const refresh = useRefresh()
  const groups = accounts.filter((a) => a.isHeader && types.includes(a.type)).sort((a, b) => a.code.localeCompare(b.code))
  const [parent, setParent] = useState<Account | null>(null)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [tried, setTried] = useState(false)
  const save = useMutation({
    mutationFn: () =>
      api<{ id: string }>('/api/accounts', {
        method: 'POST',
        body: {
          accountCode: code.trim(),
          accountName: name.trim(),
          accountType: parent!.type,
          normalBalance: parent!.normalBalance,
          parentId: parent!.id,
          permanent: parent!.type !== 'REVENUE' && parent!.type !== 'EXPENSE',
        },
      }),
    onSuccess: async (saved) => {
      await refresh()
      toast.success('Added')
      onClose()
      onSaved(saved.id)
    },
  })
  return (
    <FormSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={types[0] === 'REVENUE' || types[0] === 'EXPENSE' ? 'New category' : 'New account'}
      submitLabel="Add"
      dirty={!!name}
      busy={save.isPending}
      error={save.error?.message}
      onSubmit={() => (parent && name.trim() && code.trim() ? save.mutate() : setTried(true))}
    >
      <Field label="Name" error={tried && !name.trim() ? 'Type a name.' : undefined}>
        {(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} />}
      </Field>
      <Field label="Group" error={tried && !parent ? 'Choose a group.' : undefined}>
        {(id) => (
          <PickerField
            id={id}
            title="Group"
            queryKey={['account-groups', types.join()]}
            value={parent ? { id: parent.id, label: groupName(parent.name) } : null}
            onChange={(o) => {
              const next = groups.find((g) => g.id === o.id)!
              setParent(next)
              const children = accounts.filter((a) => a.parentId === next.id).map((a) => a.code)
              setCode(nextCode(next.code, children))
            }}
            load={async (q) =>
              groups.filter((g) => `${g.code} ${g.name}`.toLowerCase().includes(q.toLowerCase())).map((g) => ({ id: g.id, label: groupName(g.name), hint: g.code }))
            }
          />
        )}
      </Field>
      <Field label="Code" hint="Numa fills the next free code. You can change it." error={tried && !code.trim() ? 'Type a code.' : undefined}>
        {(id) => <Input id={id} value={code} onChange={(e) => setCode(e.target.value)} />}
      </Field>
    </FormSheet>
  )
}

/** Everything the old API keeps about an account. The update replaces all of it. */
interface Stored {
  id: string
  accountCode: string
  accountName: string
  accountType: AccountType
  normalBalance: string
  parentId: string | null
  isHeader: boolean
  permanent: boolean
  active: boolean
  isCashBank: boolean
  description: string | null
  fiscalTreatment: string | null
  serviceExpense: boolean | null
  closeCheckRole: string | null
  selfTestRole: string | null
}

// shortcut: switching an account on or off has no JSON endpoint; this posts the old page's form and reads back.
async function setActive(id: string, active: boolean) {
  await postForm(`/accounts/${id}/${active ? 'activate' : 'deactivate'}`, {})
  const after = await api<Stored>(`/api/accounts/${id}`)
  if (after.active !== active)
    throw new Error(active ? 'Numa could not activate this account.' : 'Numa could not deactivate this account. An account linked to a bank account must stay active.')
}

function EditForm({ stored, onDone }: { stored: Stored; onDone: () => void }) {
  const { can } = useSession()
  const refresh = useRefresh()
  const edit = can('ACCOUNT_EDIT')
  const [name, setName] = useState(stored.accountName)
  const [code, setCode] = useState(stored.accountCode)
  const [description, setDescription] = useState(stored.description ?? '')
  const [cash, setCash] = useState(stored.isCashBank)
  const [advanced, setAdvanced] = useState(false)
  const changed = name !== stored.accountName || code !== stored.accountCode || description !== (stored.description ?? '') || cash !== stored.isCashBank
  const save = useMutation({
    mutationFn: async () => {
      await api(`/api/accounts/${stored.id}`, {
        method: 'PUT',
        body: { ...stored, accountName: name.trim(), accountCode: code.trim(), description: description.trim() || null, isCashBank: cash },
      })
      // The update switches an account back on; keep it off.
      if (!stored.active) await setActive(stored.id, false)
    },
    onSuccess: () => toast.success('Saved'),
    onSettled: () => refresh().then(onDone),
    onError: (e) => toast.error(e.message),
  })
  return (
    <form
      className="mt-4 flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (name.trim() && code.trim()) save.mutate()
      }}
    >
      <Field label="Name" error={!name.trim() ? 'Type a name.' : save.error instanceof ApiError ? save.error.fieldErrors.accountName : undefined}>
        {(id) => <Input id={id} value={name} disabled={!edit} onChange={(e) => setName(e.target.value)} />}
      </Field>
      <Button variant="link" className="self-start px-0" aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}>
        {advanced ? <CaretDown size={14} weight="bold" /> : <CaretRight size={14} weight="bold" />} Advanced
      </Button>
      {advanced && (
        <>
          <Field label="Code">{(id) => <Input id={id} value={code} disabled={!edit} onChange={(e) => setCode(e.target.value)} />}</Field>
          <Field label="Note">{(id) => <Textarea id={id} value={description} disabled={!edit} onChange={(e) => setDescription(e.target.value)} />}</Field>
          {stored.accountType === 'ASSET' && !stored.isHeader && (
            <label className="flex min-h-11 items-center gap-2">
              <input type="checkbox" checked={cash} disabled={!edit} onChange={(e) => setCash(e.target.checked)} className="size-4 accent-primary" />
              Counts as cash or bank
            </label>
          )}
          <a href={`/accounts/${stored.id}/edit`} className="font-medium text-primary">
            Tax settings of this account
          </a>
        </>
      )}
      {edit && changed && (
        <Button type="submit" disabled={save.isPending || !name.trim()} className="self-start">
          {save.isPending ? 'Saving…' : 'Save'}
        </Button>
      )}
    </form>
  )
}

function CategoryDetail({ id, account, hasChildren, onDeleted }: { id: string; account?: Account; hasChildren: boolean; onDeleted: () => void }) {
  const { can } = useSession()
  const refresh = useRefresh()
  const stored = useQuery({ queryKey: ['account-stored', id], queryFn: () => api<Stored>(`/api/accounts/${id}`) })
  const [asking, setAsking] = useState(false)
  const [version, setVersion] = useState(0)
  const toggle = useMutation({
    mutationFn: (active: boolean) => setActive(id, active),
    onSuccess: () => toast.success('Saved'),
    onError: (e) => toast.error(e.message),
    onSettled: () => refresh(),
  })
  if (stored.isError) return <ErrorState message={stored.error.message} onRetry={() => void stored.refetch()} />
  if (!stored.data || !account) return <SkeletonRows rows={4} />
  const s = stored.data
  const unused = !account.lastEntryDate && !hasChildren
  return (
    <>
      <KeyValue
        items={[
          { label: 'Status', value: <StatusDot tone={s.active ? 'good' : 'neutral'}>{s.active ? 'Active' : 'Inactive'}</StatusDot> },
          { label: 'Used', value: account.lastEntryDate ? 'Has entries' : 'Never used' },
        ]}
      />
      {can('REPORT_VIEW') && (
        <Button variant="link" asChild className="px-0">
          <Link to={`/insights/explore?account=${id}`}>See chart</Link>
        </Button>
      )}
      <EditForm key={`${s.id}-${version}`} stored={s} onDone={() => setVersion((v) => v + 1)} />
      <div className="mt-5 flex flex-wrap gap-2">
        {can('ACCOUNT_EDIT') && (
          <Button variant="secondary" disabled={toggle.isPending} onClick={() => toggle.mutate(!s.active)}>
            {s.active ? 'Deactivate' : 'Activate'}
          </Button>
        )}
        {can('ACCOUNT_DELETE') && unused && (
          <Button variant="ghost" className="text-bad" onClick={() => setAsking(true)}>
            Delete
          </Button>
        )}
      </div>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        destructive
        title={`Delete ${s.accountName}?`}
        description="It was never used. It leaves the list."
        confirmLabel="Delete"
        onConfirm={async () => {
          await api(`/api/accounts/${id}`, { method: 'DELETE' })
          onDeleted()
          await refresh()
          toast.success('Deleted')
        }}
      />
    </>
  )
}

export function Categories() {
  const { can } = useSession()
  const accounts = useAccounts()
  const detail = useDetailParam('category')
  const [params, setParams] = useSearchParams()
  const tab = TABS.find((t) => t.value === params.get('kind')) ?? TABS[0]
  const [search, setSearch] = useState('')
  const [adding, setAdding] = useState(false)
  const addKey = useOpenKey(adding)

  if (accounts.isError)
    return (
      <Group>
        <ErrorState message={accounts.error.message} onRetry={() => void accounts.refetch()} />
      </Group>
    )
  const all = accounts.data ?? []
  const mine = all.filter((a) => tab.types.includes(a.type)).sort((a, b) => a.code.localeCompare(b.code))
  const q = search.trim().toLowerCase()
  const byId = new Map(all.map((a) => [a.id, a]))
  // A lone top group only repeats the tab name.
  const roots = mine.filter((a) => !a.parentId)
  const skip = new Set(tab.types.length === 1 && roots.length === 1 && roots[0].isHeader ? [roots[0].id] : [])
  const depth = (a: Account): number => {
    const parent = a.parentId ? byId.get(a.parentId) : undefined
    return parent ? depth(parent) + (skip.has(parent.id) ? 0 : 1) : 0
  }
  const rows = mine.filter((a) => !skip.has(a.id) && (!q || (!a.isHeader && `${a.code} ${a.name}`.toLowerCase().includes(q))))
  const selected = detail.id ? byId.get(detail.id) : undefined

  return (
    <div className="max-w-2xl">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented
          label="Kind"
          options={TABS}
          value={tab.value}
          onChange={(kind) => setParams({ kind }, { replace: true })}
          className="w-80 max-md:w-full"
        />
        {can('ACCOUNT_CREATE') && (
          <Button variant="soft" className="ml-auto" onClick={() => setAdding(true)}>
            <Plus size={16} weight="bold" /> {tab.value === 'accounts' ? 'New account' : 'New category'}
          </Button>
        )}
      </div>
      <SearchField value={search} onChange={setSearch} placeholder={tab.value === 'accounts' ? 'Search accounts' : 'Search categories'} className="mb-3" />
      <Group className="overflow-hidden">
        {!accounts.data ? (
          <SkeletonRows rows={8} />
        ) : !rows.length ? (
          <p className="px-4 py-6 text-muted">{q ? 'Nothing matches.' : 'Nothing here yet.'}</p>
        ) : (
          rows.map((a) => (
            <ListRow
              key={a.id}
              onClick={() => detail.open(a.id)}
              selected={detail.id === a.id}
              title={
                <span className={a.isHeader ? 'font-semibold' : 'font-normal'} style={{ paddingLeft: q ? 0 : depth(a) * 16 }}>
                  {a.isHeader ? groupName(a.name) : a.name}
                </span>
              }
              value={!a.active && <StatusDot>Inactive</StatusDot>}
              className="min-h-11 md:min-h-10"
            />
          ))
        )}
      </Group>
      <p className="px-1 pt-2 text-caption text-muted">Names show as they are in your books.</p>
      <DetailPanel param="category" title={selected && (selected.type === 'REVENUE' || selected.type === 'EXPENSE') ? 'Category' : 'Account'}>
        {(id) => <CategoryDetail key={id} id={id} account={byId.get(id)} hasChildren={all.some((a) => a.parentId === id)} onDeleted={detail.close} />}
      </DetailPanel>
      {addKey > 0 && <AddForm key={addKey} accounts={all} types={tab.types} open={adding} onClose={() => setAdding(false)} onSaved={detail.open} />}
    </div>
  )
}
