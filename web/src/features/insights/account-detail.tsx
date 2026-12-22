import { useQuery } from '@tanstack/react-query'
import { X } from '@phosphor-icons/react'
import { type ReactNode, useState } from 'react'
import { useSearchParams } from 'react-router'
import { BreakdownBars, type Column, DataList, EmptyState, ErrorState, Group, Money, Section, SkeletonRows, Term, useDetailParam, usePagedList } from '@/components/kit'
import { BalanceArea, InOutBars } from '@/components/kit/charts'
import { Button } from '@/components/ui/button'
import { AgingPage } from '@/features/sales/shared/aging'
import { addDays, today } from '@/features/sales/shared/data'
import { docParam, DocPanel } from '@/features/sales/shared/doc-detail'
import { api } from '@/lib/api'
import { formatDate, formatDay, formatMonth, formatRp, type Range, rangeFor, type RangePreset } from '@/lib/format'
import type { Account, AccountEntry, AccountOverview } from '@/lib/types'
import { cn } from '@/lib/utils'
import { TxPanel } from '../money/txn'
import { isProfitAndLoss } from './groups'
import { longMonth, rangeText } from './period'

const TERMS: Partial<Record<string, string>> = { RECEIVABLE: 'accounts receivable', PAYABLE: 'accounts payable' }
const ALL_FROM = '2000-01-01'

/** Range and filter live in the URL, so a link shows the same view and another account keeps the range. */
export function useExploreParams() {
  const [params, setParams] = useSearchParams()
  const preset = (params.get('range') as RangePreset | null) ?? '1Y'
  const range: Range =
    preset === 'CUSTOM' ? { preset, from: params.get('from') ?? today(), to: params.get('to') ?? today() } : rangeFor(preset)
  const [ffrom, fto] = (params.get('at') ?? '').split('_')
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
  return {
    range,
    setRange: (r: Range) =>
      patch({ range: r.preset === '1Y' ? null : r.preset, from: r.preset === 'CUSTOM' ? r.from! : null, to: r.preset === 'CUSTOM' ? r.to! : null, at: null }),
    at: ffrom && fto ? { from: ffrom, to: fto } : null,
    against: params.get('vs'),
    patch,
  }
}

function useOverview(id: string, from: string, to: string, grain: string) {
  return useQuery({
    queryKey: ['overview', id, from, to, grain],
    queryFn: () => api<AccountOverview>(`/api/numa/accounts/${id}/overview?from=${from}&to=${to}${grain && `&grain=${grain}`}`),
    placeholderData: (previous) => (previous?.account.id === id ? previous : undefined),
  })
}

/** "All" asks from a fixed early date: drop the empty buckets before the first entry. */
function trim<T extends { balance: number; increase: number; decrease: number }>(series: T[]) {
  const first = series.findIndex((p) => p.balance || p.increase || p.decrease)
  return first < 0 ? [] : series.slice(Math.max(0, first - 1))
}

/** First day of the chart bucket that ends on `end`. */
function bucketStart(series: { date: string }[], end: string, rangeFrom: string) {
  const i = series.findIndex((p) => p.date === end)
  return i > 0 ? addDays(series[i - 1].date, 1) : rangeFrom > ALL_FROM ? rangeFrom : `${end.slice(0, 7)}-01`
}

/** One account: balance over time, up and down, what makes it up, and its entries. */
export function AccountDetail({ account, actions, hideName }: { account: Account; actions?: ReactNode; hideName?: boolean }) {
  const { range, setRange, at, against, patch } = useExploreParams()
  const from = range.from ?? ALL_FROM
  const to = range.to ?? today()
  const line = useOverview(account.id, from, to, range.preset === 'ALL' || (range.preset === 'CUSTOM' && to > addDays(from, 1000)) ? 'MONTH' : 'DAY')
  const bars = useOverview(account.id, from, to, '')
  const entryDetail = useDetailParam('tx')
  const docDetail = useDetailParam('doc')

  const query = new URLSearchParams({ from: at?.from ?? from, to: at?.to ?? to })
  if (against) query.set('counterAccountId', against)
  const url = `/api/numa/accounts/${account.id}/entries?${query}`
  const entries = usePagedList<AccountEntry>(['entries', url], url)

  const cash = account.isCashBank
  const flow = isProfitAndLoss(account)
  const names = cash ? { in: 'Money in', out: 'Money out' } : { in: 'Went up', out: 'Went down' }
  const data = bars.data
  const series = trim(data?.series ?? [])
  const points = trim(line.data?.series ?? [])
  const step = series.length > 1 ? (Date.parse(series[1].date) - Date.parse(series[0].date)) / 86_400_000 : 1
  const manyYears = series.length > 14 && step > 10
  const barKey = (key: string, long?: boolean) => {
    if (step <= 10) return long ? (step > 1 ? `Week to ${formatDate(key)}` : formatDate(key)) : formatDay(key)
    if (long) return longMonth(key.slice(0, 7))
    return manyYears ? `${formatMonth(key)} ’${key.slice(2, 4)}` : formatMonth(key)
  }
  const against_ = data?.breakdown.find((b) => b.id === against)
  const [showAll, setShowAll] = useState(false)

  const filterTo = (end: string, list: { date: string }[]) => patch({ at: `${bucketStart(list, end, from)}_${end}`, vs: null })
  const openEntry = (e: AccountEntry) => {
    if (e.source && /^(INVOICE|BILL)/.test(e.source.type)) docDetail.open(docParam(e.source.type.startsWith('BILL') ? 'bill' : 'invoice', e.source.id))
    else entryDetail.open(e.transactionId)
  }
  const amount = (e: AccountEntry) => e.increase - e.decrease
  const columns: Column<AccountEntry>[] = [
    { key: 'date', header: 'Date', cell: (e) => <span className="num text-muted">{formatDate(e.date)}</span> },
    {
      key: 'what',
      header: 'What',
      slot: 'title',
      cell: (e) => (
        <span title={e.description}>
          <span className="block truncate">{e.description}</span>
          <span className="block truncate text-caption font-normal text-muted max-md:hidden">{e.counterAccounts.join(', ')}</span>
        </span>
      ),
    },
    { key: 'phone', header: '', slot: 'subtitle', cell: (e) => `${formatDate(e.date)} · ${e.counterAccounts.join(', ')}`, className: 'hidden' },
    {
      key: 'amount',
      header: cash ? 'Amount' : 'Change',
      slot: 'value',
      align: 'right',
      cell: (e) => (cash ? <Money value={amount(e)} signed /> : <span className="num">{formatRp(amount(e), true)}</span>),
    },
    {
      key: 'balance',
      header: flow ? 'Total so far' : 'Balance after',
      slot: 'meta',
      align: 'right',
      cell: (e) => <Money value={e.runningBalance} muted />,
      className: '[html[data-panel]_&]:max-2xl:hidden',
    },
  ]

  if (bars.isError)
    return (
      <Group>
        <ErrorState message={bars.error.message} onRetry={() => void bars.refetch()} />
      </Group>
    )

  const role = account.role
  const term = role && TERMS[role]
  const label = flow ? `Total, ${range.preset === 'ALL' ? 'all time' : rangeText(from, to)}` : to >= today() ? 'Balance now' : `Balance on ${formatDate(to)}`
  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
        <h2 className={cn('min-w-0 text-section break-words', hideName && 'sr-only')}>
          {term ? (
            <Term accounting={term}>{account.name}</Term>
          ) : (
            account.name
          )}
        </h2>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      <Group className="mb-6 p-4 md:p-5">
        <BalanceArea
          title={label}
          loading={!line.data}
          data={points}
          range={range}
          onRangeChange={setRange}
          onPointClick={(p) => filterTo(p.date, points)}
        />
      </Group>

      {(role === 'RECEIVABLE' || role === 'PAYABLE') && (
        <Section title={role === 'RECEIVABLE' ? 'Who owes you today' : 'Who you owe today'}>
          <AgingPage side={role === 'RECEIVABLE' ? 'sales' : 'purchases'} embedded />
        </Section>
      )}

      <div className="grid items-start gap-x-6 2xl:grid-cols-2">
        <Section title={names.in === 'Money in' ? 'Money in and out' : 'Up and down'}>
          <Group className="p-4 md:p-5">
            <InOutBars
              loading={!data}
              names={names}
              formatKey={barKey}
              data={series.map((p) => ({ month: p.date, in: p.increase, out: p.decrease }))}
              selected={at && series.some((p) => p.date === at.to && bucketStart(series, p.date, from) === at.from) ? at.to : null}
              onSelect={(key) => (key ? filterTo(key, series) : patch({ at: null }))}
              height={160}
            />
          </Group>
        </Section>
        <Section title="What makes this up">
          <Group className="p-4 md:p-5">
            {!data ? (
              <SkeletonRows rows={3} />
            ) : data.breakdown.length === 0 ? (
              <EmptyState title="No entries in this period" className="py-6" />
            ) : (
              <>
                <p className="mb-2 text-caption text-muted">
                  {flow ? 'Where it came from, by the other account.' : 'Change in this period, by the other account.'}
                </p>
                <BreakdownBars items={data.breakdown} selectedId={against} onSelect={(id) => patch({ vs: id, at: null })} limit={showAll ? 100 : 6} />
                {data.breakdown.length > 6 && (
                  <Button variant="link" size="sm" className="px-0" onClick={() => setShowAll(!showAll)}>
                    {showAll ? 'Show less' : 'Show all'}
                  </Button>
                )}
              </>
            )}
          </Group>
        </Section>
      </div>

      <Section title="Entries">
        {(at || against) && (
          <p className="mb-2 flex flex-wrap items-center gap-2" aria-live="polite">
            <span className="text-caption text-muted">Showing only:</span>
            {at && (
              <Button variant="soft" size="sm" onClick={() => patch({ at: null })} aria-label={`Remove filter ${rangeText(at.from, at.to)}`}>
                {rangeText(at.from, at.to)} <X size={14} weight="bold" />
              </Button>
            )}
            {against && (
              <Button variant="soft" size="sm" onClick={() => patch({ vs: null })} aria-label="Remove account filter" className="max-w-full">
                <span className="truncate">{against_?.label ?? 'One account'}</span> <X size={14} weight="bold" />
              </Button>
            )}
          </p>
        )}
        <DataList
          label={`Entries of ${account.name}`}
          {...entries}
          columns={columns}
          rowKey={(e) => e.transactionId}
          selectedKey={entryDetail.id}
          onRowClick={openEntry}
          empty={<EmptyState title="No entries" body="Choose a longer period or remove the filter." />}
        />
      </Section>
      <TxPanel />
      <DocPanel />
    </div>
  )
}
