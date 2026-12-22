import { useMutation, useQuery } from '@tanstack/react-query'
import { DotsThree, Paperclip } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import {
  type Column, ConfirmDialog, DataList, DateField, EmptyState, ErrorState, Field, Group, Money, PickerField, SearchField, SkeletonRows,
  useDetailParam, usePagedList,
} from '@/components/kit'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { fieldStyles } from '@/components/ui/input'
import { fetchAll, usable, useAccounts, useOpenKey, useRefresh } from '@/features/sales/shared/data'
import { api } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { useSession } from '@/lib/session'
import type { TransactionPage, TransactionRow } from '@/lib/types'
import { useIsMobile } from '@/lib/utils'
import { rangeText } from '../insights/period'
import { JournalForm } from './money-form'
import { TxAmount, TxRow, TxStatus, WayIcon, where } from './txn'

const DIRECTIONS = [['IN', 'Money in'], ['OUT', 'Money out'], ['TRANSFER', 'Moved between accounts']]
const STATUSES = [['POSTED', 'In the books'], ['DRAFT', 'Drafts'], ['VOID', 'Cancelled']]

const columns: Column<TransactionRow>[] = [
  { key: 'date', header: 'Date', cell: (r) => <span className="num text-muted">{formatDate(r.date)}</span> },
  {
    key: 'what',
    header: 'What',
    slot: 'title',
    cell: (r) => (
      <span className="flex items-center gap-3">
        <WayIcon direction={r.direction} />
        <span className="truncate font-medium" title={r.description}>
          {r.description}
        </span>
        {r.hasDocuments && <Paperclip size={14} className="shrink-0 text-muted" aria-label="Has a file" />}
        <TxStatus status={r.status} />
      </span>
    ),
  },
  {
    key: 'category',
    header: 'Category and account',
    cell: (r) => (
      <span className="block max-w-56 truncate" title={where(r)}>
        {r.direction === 'TRANSFER' ? `To ${r.categoryName}` : r.categoryName}
        <span className="block truncate text-caption text-muted">{r.accountName}</span>
      </span>
    ),
    className: '[html[data-panel]_&]:max-2xl:hidden',
  },
  { key: 'amount', header: 'Amount', align: 'right', cell: (r) => <TxAmount row={r} /> },
]

export function Activity() {
  const { can } = useSession()
  const mobile = useIsMobile()
  const refresh = useRefresh()
  const [params, setParams] = useSearchParams()
  const detail = useDetailParam('tx')
  const accounts = useAccounts()
  const patch = (changes: Record<string, string | null>) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        for (const [k, v] of Object.entries(changes)) {
          if (v) next.set(k, v)
          else next.delete(k)
        }
        return next
      },
      { replace: true, preventScrollReset: true },
    )

  const [from, to, account, category, direction, status] = ['from', 'to', 'account', 'category', 'way', 'status'].map((k) => params.get(k) ?? '')
  const [search, setSearch] = useState(params.get('q') ?? '')
  const [q, setQ] = useState(search.trim())
  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), 250)
    return () => clearTimeout(timer)
  }, [search])

  const query = new URLSearchParams()
  for (const [k, v] of Object.entries({ q, from, to, accountId: account, categoryId: category, direction, status })) if (v) query.set(k, v)
  const url = `/api/numa/transactions${query.size ? `?${query}` : ''}`
  const list = usePagedList<TransactionRow>(['transactions', url], url)
  const totals = useQuery({
    queryKey: ['transactions', 'summary', url],
    queryFn: () => api<TransactionPage>(`${url}${query.size ? '&' : '?'}size=1`),
    placeholderData: (p) => p,
  })

  const name = (id: string) => accounts.data?.find((a) => a.id === id)?.name ?? '…'
  const active = [
    from && to ? rangeText(from, to) : from ? `from ${formatDate(from)}` : to ? `to ${formatDate(to)}` : '',
    account && name(account),
    category && name(category),
    DIRECTIONS.find(([v]) => v === direction)?.[1],
    STATUSES.find(([v]) => v === status)?.[1],
  ].filter(Boolean)
  const clear = () => patch({ from: null, to: null, account: null, category: null, way: null, status: null })

  const [journal, setJournal] = useState(false)
  const journalKey = useOpenKey(journal)
  const [asking, setAsking] = useState(false)
  const saveAll = useMutation({
    mutationFn: async () => {
      const ids = (await fetchAll<TransactionRow>(url)).filter((r) => r.status === 'DRAFT').map((r) => r.id)
      return api<{ successCount: number; failureCount: number; results: { errorMessage: string | null }[] }>('/api/transactions/bulk-post', {
        method: 'POST',
        body: { transactionIds: ids },
      })
    },
    onSuccess: async (result) => {
      await refresh()
      if (result.failureCount)
        toast.error(`${result.successCount} saved, ${result.failureCount} not saved. ${result.results.find((r) => r.errorMessage)?.errorMessage ?? ''}`)
      else toast.success(`${result.successCount} saved to books`)
    },
  })

  const picker = (label: string, value: string, key: string, keep: (a: ReturnType<typeof usable>[number]) => boolean) => (
    <Field label={label}>
      {(id) => (
        <PickerField
          id={id}
          title={label}
          placeholder="Any"
          queryKey={['filter', key, String(accounts.data?.length ?? 0)]}
          value={value ? { id: value, label: name(value) } : null}
          onChange={(o) => patch({ [key]: o.id })}
          load={async (text) =>
            usable(accounts.data ?? [])
              .filter((a) => keep(a) && a.name.toLowerCase().includes(text.toLowerCase()))
              .map((a) => ({ id: a.id, label: a.name }))
          }
        />
      )}
    </Field>
  )
  const radios = (legend: string, key: string, value: string, options: string[][]) => (
    <Field label={legend}>
      {(id) => (
        <select id={id} value={value} onChange={(e) => patch({ [key]: e.target.value })} className={fieldStyles}>
          <option value="">Any</option>
          {options.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      )}
    </Field>
  )

  const empty =
    active.length || q ? (
      <EmptyState
        title="Nothing matches"
        body="Try another word or show everything."
        action={
          <Button
            variant="secondary"
            onClick={() => {
              setSearch('')
              clear()
            }}
          >
            Show everything
          </Button>
        }
      />
    ) : (
      <EmptyState
        title="No money recorded yet"
        body="Record what comes in and what goes out."
        action={can('TRANSACTION_CREATE') && <Button onClick={() => patch({ new: 'out' })}>Record money out</Button>}
      />
    )

  return (
    <>
      <div className="mb-3 flex items-center gap-2">
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="Search activity"
          className="min-w-0 flex-1"
          filterCount={active.length}
          onClearFilters={clear}
          filters={
            <>
              <div className="grid gap-3">
                <Field label="From">{(id) => <DateField id={id} value={from} onChange={(v) => patch({ from: v })} />}</Field>
                <Field label="To">{(id) => <DateField id={id} value={to} onChange={(v) => patch({ to: v })} />}</Field>
              </div>
              {picker('Account', account, 'account', (a) => a.isCashBank)}
              {picker('Category', category, 'category', (a) => !a.isCashBank)}
              {radios('In or out', 'way', direction, DIRECTIONS)}
              {radios('Status', 'status', status, STATUSES)}
            </>
          }
        />
        {can('TRANSACTION_CREATE') && (
          <>
            <Button variant="soft" className="max-md:hidden" onClick={() => patch({ new: 'in' })}>
              Money in
            </Button>
            <Button variant="soft" className="max-md:hidden" onClick={() => patch({ new: 'out' })}>
              Money out
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="secondary" size="icon" aria-label="More">
                  <DotsThree size={20} weight="bold" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => patch({ new: 'transfer' })}>Move money</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setJournal(true)}>Book entry by hand</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </div>

      {active.length > 0 && (
        <p className="mb-2 flex items-center gap-2 px-1 text-caption text-muted">
          <span className="min-w-0 truncate">Showing: {active.join(', ')}</span>
          <Button variant="link" size="sm" className="shrink-0 px-1" onClick={clear}>
            Show everything
          </Button>
        </p>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-1 px-1" aria-live="polite">
        {totals.data ? (
          <>
            {/* In and out count only entries in the books, so they say nothing about drafts. */}
            {status !== 'DRAFT' && (
              <>
                <p className="text-caption text-muted">
                  In <Money value={totals.data.summary.in} className="ml-1 text-section text-ink" />
                </p>
                <p className="text-caption text-muted">
                  Out <Money value={totals.data.summary.out} className="ml-1 text-section text-ink" />
                </p>
              </>
            )}
            <p className="num ml-auto text-caption text-muted">
              {totals.data.total} {totals.data.total === 1 ? 'entry' : 'entries'}
            </p>
          </>
        ) : (
          <span className="skeleton h-5 w-64" />
        )}
      </div>

      {status === 'DRAFT' && !!totals.data?.total && can('TRANSACTION_POST') && (
        <Button variant="soft" className="mb-3 max-md:w-full" disabled={saveAll.isPending} onClick={() => setAsking(true)}>
          {saveAll.isPending ? 'Saving…' : 'Save all to books'}
        </Button>
      )}

      {mobile ? (
        <DateList list={list} empty={empty} selected={detail.id} onOpen={detail.open} />
      ) : (
        <DataList label="Activity" {...list} columns={columns} rowKey={(r) => r.id} selectedKey={detail.id} onRowClick={(r) => detail.open(r.id)} empty={empty} />
      )}

      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Save all drafts to books?"
        description={`${totals.data?.total ?? 0} drafts in this list change your balances. You can cancel an entry later.`}
        confirmLabel="Save all"
        onConfirm={() => saveAll.mutateAsync()}
      />
      {journalKey > 0 && <JournalForm key={journalKey} open={journal} onOpenChange={setJournal} />}
    </>
  )
}

/** Phone list: one group per day. */
function DateList({
  list,
  empty,
  selected,
  onOpen,
}: {
  list: ReturnType<typeof usePagedList<TransactionRow>>
  empty: React.ReactNode
  selected: string | null
  onOpen: (id: string) => void
}) {
  if (list.loading)
    return (
      <Group>
        <SkeletonRows rows={6} leading />
      </Group>
    )
  if (list.error && !list.rows.length)
    return (
      <Group>
        <ErrorState message={list.error} onRetry={list.onRetry} />
      </Group>
    )
  if (!list.rows.length) return <Group>{empty}</Group>
  const days = [...new Set(list.rows.map((r) => r.date))]
  return (
    <>
      {days.map((day) => (
        <section key={day} className="mb-4">
          <h2 className="px-1 pb-1 text-caption font-semibold text-muted">{formatDate(day)}</h2>
          <Group>
            {list.rows
              .filter((r) => r.date === day)
              .map((r) => (
                <TxRow key={r.id} row={r} selected={selected === r.id} onClick={() => onOpen(r.id)} />
              ))}
          </Group>
        </section>
      ))}
      {list.hasMore && (
        <Button variant="ghost" className="w-full" disabled={list.loadingMore} onClick={list.onLoadMore}>
          {list.loadingMore ? 'Loading…' : 'Show more'}
        </Button>
      )}
    </>
  )
}
