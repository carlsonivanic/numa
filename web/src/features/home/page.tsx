import { useQuery } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowsClockwise, ArrowUpRight, Bank, Bell, CalendarBlank, FileText, NotePencil, Receipt, WarningCircle, type Icon } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { AmountsToggle, ErrorState, Group, ListRow, Money, PageHeader, Section, Segmented, SkeletonChart, SkeletonRows, useDetailParam } from '@/components/kit'
import { BalanceArea, InOutBars } from '@/components/kit/charts'
import { useAccounts } from '@/features/sales/shared/data'
import { DocPanel } from '@/features/sales/shared/doc-detail'
import { api } from '@/lib/api'
import { formatDate, formatMonth, formatRp, rangeFor } from '@/lib/format'
import { useSession } from '@/lib/session'
import type { Home, HomeTask, TaskType } from '@/lib/types'
import { monthRange } from '../insights/period'
import { AccountRow } from '../money/accounts'
import { TxPanel, TxRow } from '../money/txn'

type Span = '1M' | '3M' | '6M' | '1Y'
const SPANS = (['1M', '3M', '6M', '1Y'] as const).map((s) => ({ value: s, label: s }))

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** What each task says, and the one place that shows exactly those items. */
const TASKS: Record<TaskType, { icon: Icon; title: (t: HomeTask) => string; to: string; tone?: string }> = {
  OVERDUE_INVOICES: { icon: WarningCircle, title: (t) => count(t.count, 'overdue invoice'), to: '/sales?group=OVERDUE', tone: 'text-bad' },
  BILLS_DUE: { icon: Receipt, title: (t) => `${count(t.count, 'bill')} to pay`, to: '/purchases?group=TO_PAY' },
  DRAFTS: { icon: NotePencil, title: (t) => `${count(t.count, 'draft')} not in the books`, to: '/money?status=DRAFT' },
  BANK_MATCHING: { icon: Bank, title: (t) => `${count(t.count, 'bank line')} to match`, to: '/money/matching' },
  TAX_DEADLINE: { icon: CalendarBlank, title: (t) => count(t.count, 'tax date'), to: '/taxes' },
  SCHEDULE_ENTRIES: { icon: ArrowsClockwise, title: (t) => `${count(t.count, 'scheduled entry', 'scheduled entries')} to save`, to: '/money/scheduled?tab=spread' },
  ALERTS: { icon: Bell, title: (t) => count(t.count, 'alert'), to: '/preferences/alerts' },
}

function ToDo({ tasks, today }: { tasks: HomeTask[]; today: string }) {
  if (!tasks.length) return <p className="px-1 text-muted">Nothing to do today.</p>
  return (
    <Group>
      {tasks.map((t) => {
        const task = TASKS[t.type]
        if (!task) return null
        return (
          <ListRow
            key={t.type}
            to={task.to}
            leading={<task.icon size={20} className={task.tone} />}
            title={task.title(t)}
            subtitle={t.dueDate && `${t.type === 'TAX_DEADLINE' ? `${t.label}, ` : ''}${t.dueDate < today ? 'late since' : 'due'} ${formatDate(t.dueDate)}`}
            value={t.amount ? <Money value={t.amount} /> : undefined}
            chevron
          />
        )
      })}
    </Group>
  )
}

function Cash({ home }: { home: Home }) {
  const { can } = useSession()
  const [span, setSpan] = useState<Span>('6M')
  const accounts = useAccounts()
  const history = new Map(accounts.data?.map((a) => [a.id, a.balance12m]))
  const from = rangeFor(span).from!
  const place = (id: string) => (can('REPORT_VIEW') ? `/insights/explore?account=${id}` : `/money/accounts?account=${id}`)
  return (
    <Group>
      <div className="p-4 pb-3 md:p-5 md:pb-3">
        <BalanceArea
          title={
            <span className="flex items-center gap-1">
              Cash now
              <AmountsToggle className="-my-1 max-md:-my-2 max-md:size-11" />
            </span>
          }
          data={home.cash.series.filter((p) => p.date >= from)} height={180} />
        <Segmented label="Period" options={SPANS} value={span} onChange={setSpan} className="mt-3" />
      </div>
      <div className="border-t border-line">
        {home.cash.accounts.map((a) => (
          <AccountRow key={a.id} name={a.name} balance={a.balance} history={history.get(a.id)} to={can('ACCOUNT_VIEW') ? place(a.id) : undefined} />
        ))}
      </div>
    </Group>
  )
}

function QuickActions() {
  const { can } = useSession()
  const actions = [
    { label: 'Money in', icon: ArrowDownLeft, to: '/money?new=in', perm: 'TRANSACTION_CREATE' },
    { label: 'Money out', icon: ArrowUpRight, to: '/money?new=out', perm: 'TRANSACTION_CREATE' },
    { label: 'Invoice', icon: FileText, to: '/sales?new=invoice', perm: 'INVOICE_CREATE' },
    { label: 'Bill', icon: Receipt, to: '/purchases?new=bill', perm: 'BILL_CREATE' },
  ].filter((a) => can(a.perm))
  return (
    <div className="order-2 mb-6 flex justify-around md:hidden">
      {actions.map((a) => (
        <Link key={a.label} to={a.to} className="press flex w-20 flex-col items-center gap-1.5 text-caption font-medium select-none">
          <span className="flex size-13 items-center justify-center rounded-full bg-primary text-white">
            <a.icon size={22} weight="bold" />
          </span>
          {a.label}
        </Link>
      ))}
    </div>
  )
}

function Owed({ title, to, data, word }: { title: string; to: string; data: Home['receivable']; word: string }) {
  const differs = Math.abs(data.ledgerBalance - data.total) >= 1
  return (
    <ListRow
      to={to}
      title={title}
      subtitle={
        <>
          {data.overdue > 0 ? <span className="text-bad">{formatRp(data.overdue)} overdue</span> : data.count ? `${count(data.count, word)}, none overdue` : `No open ${word}`}
          {differs && <span className="block">The books show {formatRp(data.ledgerBalance)}</span>}
        </>
      }
      value={<Money value={data.total} />}
      chevron
    />
  )
}

export default function HomePage() {
  const { can } = useSession()
  const navigate = useNavigate()
  const detail = useDetailParam('tx')
  const query = useQuery({ queryKey: ['home'], queryFn: () => api<Home>('/api/numa/home') })
  const home = query.data

  const now = home?.months.at(-1)
  const before = home?.months.at(-2)

  return (
    <>
      <PageHeader title="Home" />
      {query.isError ? (
        <Group>
          <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        </Group>
      ) : !home || !now || !before ? (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <Group>
            <SkeletonChart />
          </Group>
          <Group>
            <SkeletonRows rows={5} />
          </Group>
        </div>
      ) : (
        // Phones, and desktop beside an open side panel: one column in the `order` below. Else two columns.
        <div className="flex flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-x-6 [html[data-panel]_&]:max-2xl:flex [html[data-panel]_&]:max-2xl:items-stretch">
          <div className="contents lg:block lg:min-w-0 [html[data-panel]_&]:max-2xl:contents">
            <Section className="order-1">
              <Cash home={home} />
            </Section>
            <Section title="Money in and out" className="order-4">
              <Group className="p-4 md:p-5">
                <InOutBars
                  data={home.months.map((m) => ({ month: m.month, in: m.moneyIn, out: m.moneyOut }))}
                  height={180}
                  onSelect={(month) => {
                    if (!month) return
                    const r = monthRange(month)
                    void navigate(`/money?from=${r.from}&to=${r.to}`)
                  }}
                />
              </Group>
            </Section>
            {can('TRANSACTION_VIEW') && (
              <Section
                title="Last activity"
                className="order-7"
                action={
                  <Link to="/money" className="text-caption font-semibold text-primary">
                    See all
                  </Link>
                }
              >
                <Group>
                  {home.recent.map((row) => (
                    <TxRow key={row.id} row={row} selected={detail.id === row.id} onClick={() => detail.open(row.id)} />
                  ))}
                  {!home.recent.length && <p className="px-4 py-6 text-muted">No money recorded yet.</p>}
                </Group>
              </Section>
            )}
          </div>
          <div className="contents lg:block [html[data-panel]_&]:max-2xl:contents">
            <QuickActions />
            <Section title="To do" className="order-3">
              <ToDo tasks={home.tasks} today={home.asOf} />
            </Section>
            <Section title={`Profit in ${formatMonth(now.month)}`} className="order-5">
              <Group className="p-4">
                <Money value={now.profit} size="stat" />
                <p className="mt-1">
                  {now.profit === before.profit ? (
                    `The same as in ${formatMonth(before.month)}.`
                  ) : (
                    <>
                      {formatRp(Math.abs(now.profit - before.profit))} {now.profit > before.profit ? 'better' : 'worse'} than {formatMonth(before.month)} (
                      {formatRp(before.profit)}).
                    </>
                  )}
                </p>
                <p className="mt-2 text-caption text-muted">
                  Income {formatRp(now.income)}, expenses {formatRp(now.expense)}.{' '}
                  {can('REPORT_VIEW') && (
                    <Link to="/insights/reports?report=profit-loss&period=this-month" className="font-semibold text-primary">
                      See why
                    </Link>
                  )}
                </p>
              </Group>
            </Section>
            <Section title="Open money" className="order-6">
              <Group>
                {can('INVOICE_VIEW') && <Owed title="Owed to you" to="/sales/owed" data={home.receivable} word="invoice" />}
                {can('BILL_VIEW') && <Owed title="You owe" to="/purchases/owe" data={home.payable} word="bill" />}
              </Group>
            </Section>
          </div>
        </div>
      )}
      <TxPanel />
      <DocPanel />
    </>
  )
}
