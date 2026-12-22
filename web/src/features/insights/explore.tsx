import { CaretUpDown } from '@phosphor-icons/react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { BottomSheet, EmptyState, ErrorState, Group, Money, SearchField, SkeletonChart, SkeletonRows } from '@/components/kit'
import { useAccounts } from '@/features/sales/shared/data'
import type { Account } from '@/lib/types'
import { useIsMobile } from '@/lib/utils'
import { AccountRow } from '../money/accounts'
import { AccountDetail } from './account-detail'
import { grouped, groupOf } from './groups'

function Tree({ accounts, selected, onSelect }: { accounts: Account[]; selected?: string; onSelect: (id: string) => void }) {
  const [search, setSearch] = useState('')
  const groups = grouped(accounts, search)
  return (
    <>
      <SearchField value={search} onChange={setSearch} placeholder="Search accounts" className="mb-3" />
      {groups.length === 0 && <p className="px-1 py-4 text-muted">No account matches.</p>}
      {groups.map((g) => (
        <section key={g.group} className="mb-4">
          <h2 className="flex justify-between gap-3 px-1 pb-1 text-caption font-semibold text-muted">
            <span>
              {g.group}
              {(g.group === 'Income' || g.group === 'Expenses') && ' this year'}
            </span>
            <Money value={g.total} />
          </h2>
          <Group>
            {g.items.map((a) => (
              <AccountRow key={a.id} name={a.name} balance={a.balance} history={a.balance12m} selected={a.id === selected} onClick={() => onSelect(a.id)} />
            ))}
          </Group>
        </section>
      ))}
    </>
  )
}

export function Explore() {
  const mobile = useIsMobile()
  const accounts = useAccounts()
  const [params, setParams] = useSearchParams()
  const [picking, setPicking] = useState(false)

  if (accounts.isError)
    return (
      <Group>
        <ErrorState message={accounts.error.message} onRetry={() => void accounts.refetch()} />
      </Group>
    )
  if (!accounts.data)
    return (
      <div className="grid gap-6 md:grid-cols-[18rem_minmax(0,1fr)]">
        <Group className="max-md:hidden">
          <SkeletonRows rows={8} />
        </Group>
        <Group>
          <SkeletonChart />
        </Group>
      </div>
    )

  const account = accounts.data.find((a) => a.id === params.get('account')) ?? grouped(accounts.data)[0]?.items[0]
  if (!account)
    return (
      <Group>
        <EmptyState title="No accounts yet" />
      </Group>
    )
  // Another account keeps the range and drops the filter.
  const select = (id: string) => {
    const next = new URLSearchParams(params)
    for (const key of ['at', 'vs', 'tx', 'doc']) next.delete(key)
    next.set('account', id)
    setParams(next, { preventScrollReset: true })
    setPicking(false)
    window.scrollTo({ top: 0 })
  }
  const tree = <Tree accounts={accounts.data} selected={account.id} onSelect={select} />

  if (mobile)
    return (
      <>
        <button type="button" onClick={() => setPicking(true)} className="group-surface press-row mb-4 flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left">
          <span className="min-w-0 flex-1">
            <span className="block text-caption text-muted">{groupOf(account)}</span>
            <span className="block truncate text-row">{account.name}</span>
          </span>
          <CaretUpDown size={18} className="shrink-0 text-muted" />
          <span className="sr-only">Choose another account</span>
        </button>
        <BottomSheet open={picking} onOpenChange={setPicking} title="Accounts" tall bodyClassName="bg-background pt-2">
          {tree}
        </BottomSheet>
        <AccountDetail key={account.id} account={account} hideName />
      </>
    )
  return (
    <div className="grid grid-cols-[18rem_minmax(0,1fr)] items-start gap-6 max-lg:grid-cols-[15rem_minmax(0,1fr)] [html[data-panel]_&]:max-2xl:grid-cols-1">
      <aside aria-label="Accounts" className="sticky top-14 -mx-1 max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain px-1 [html[data-panel]_&]:max-2xl:hidden">
        {tree}
      </aside>
      <AccountDetail key={account.id} account={account} />
    </div>
  )
}
