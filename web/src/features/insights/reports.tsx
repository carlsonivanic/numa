import { useQuery } from '@tanstack/react-query'
import { CaretDown, CaretRight, FilePdf, FileXls, Printer } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import {
  BackLink, DetailPanel, EmptyState, ErrorState, Group, ListRow, Money, Section, Segmented, SkeletonRows, useDetailParam,
} from '@/components/kit'
import { BalanceArea } from '@/components/kit/charts'
import { Button } from '@/components/ui/button'
import { today } from '@/features/sales/shared/data'
import { api } from '@/lib/api'
import { formatDate, formatNumber } from '@/lib/format'
import type { AccountEntry, AccountOverview, Page } from '@/lib/types'
import { cn, useIsMobile } from '@/lib/utils'
import { PeriodPicker, usePeriod } from './period-picker'
import { rangeText } from './period'

const NATIVE = [
  { id: 'profit-loss', name: 'Profit and loss', purpose: 'What you earned and what you spent in a period.' },
  { id: 'balance-sheet', name: 'What you own and owe', purpose: 'Your money, things and debts on one date.' },
  { id: 'cash-flow', name: 'Cash flow', purpose: 'Why your cash went up or down.' },
  { id: 'trial-balance', name: 'Account check', purpose: 'Every account with debit and credit, for your accountant.' },
]
const SERVER = [
  ['/reports/project-profitability', 'Profit per project', 'Income and cost of one project.'],
  ['/reports/client-profitability', 'Profit per customer', 'Which customers make you money.'],
  ['/reports/aging/receivables', 'Late payments report', 'Open invoices by age.'],
  ['/reports/tag-summary', 'Totals per tag', 'Money grouped by your tags.'],
  ['/analysis-reports', 'Analysis reports', 'Written reviews of your numbers.'],
  ['/inventory/reports', 'Stock reports', 'Stock value and movements.'],
]

interface Row {
  accountId: string | null
  code: string | null
  name: string
  level: number
  isTotal: boolean
  amount: number
  compareAmount: number | null
  debit: number | null
  credit: number | null
}
interface Report {
  from: string | null
  to: string
  compare: { from: string | null; to: string } | null
  sections: { key: string; label: string; total: number; compareTotal: number | null; rows: Row[] }[]
  totals: { key: string; label: string; amount: number; compareAmount: number | null }[]
  balanced: boolean | null
  exports: { pdf?: string; excel?: string }
}

/** "Income" then "PENDAPATAN" says the same twice: drop the only top header of a section and pull its rows left. */
function withoutTop(rows: Row[]) {
  const top = rows.filter((r) => r.level === 0 && r.isTotal)
  return top.length === 1 ? rows.filter((r) => r !== top[0]).map((r) => ({ ...r, level: Math.max(0, r.level - 1) })) : rows
}

const AS_OF = ['balance-sheet', 'trial-balance']
// shortcut: the shell has no print styles; these hide it while a report prints.
const PRINT_CSS = '@media print { aside, nav, header, .sticky { display: none !important } html, body { background: white !important } }'

function ReportList() {
  return (
    <div className="max-w-2xl">
      <Section>
        <Group>
          {NATIVE.map((r) => (
            <ListRow key={r.id} to={`/insights/reports?report=${r.id}`} title={r.name} subtitle={r.purpose} chevron />
          ))}
        </Group>
      </Section>
      <Section title="More reports">
        <Group>
          {SERVER.map(([href, name, purpose]) => (
            <ListRow key={href} href={href} title={name} subtitle={purpose} chevron />
          ))}
        </Group>
      </Section>
    </div>
  )
}

/** Chart and entries of one account for the period of the report. */
function Peek({ id, from, to }: { id: string; from: string | null; to: string }) {
  const tx = useDetailParam('tx')
  const start = from ?? `${Number(to.slice(0, 4)) - 1}${to.slice(4)}`
  const overview = useQuery({
    queryKey: ['overview', id, start, to, ''],
    queryFn: () => api<AccountOverview>(`/api/numa/accounts/${id}/overview?from=${start}&to=${to}`),
  })
  const entries = useQuery({
    queryKey: ['entries', 'peek', id, start, to],
    queryFn: () => api<Page<AccountEntry>>(`/api/numa/accounts/${id}/entries?from=${start}&to=${to}&size=30`),
  })
  if (overview.isError) return <ErrorState message={overview.error.message} onRetry={() => void overview.refetch()} />
  return (
    <>
      <BalanceArea title={overview.data?.account.name ?? ' '} loading={!overview.data} data={overview.data?.series ?? []} height={160} />
      <Button variant="link" asChild className="mt-1 px-0">
        <Link to={`/insights/explore?account=${id}&range=CUSTOM&from=${start}&to=${to}`}>Open in Explore</Link>
      </Button>
      {entries.isPending ? (
        <SkeletonRows rows={4} />
      ) : !entries.data?.items.length ? (
        <EmptyState title="No entries in this period" />
      ) : (
        <div className="-mx-4">
          {entries.data.items.map((e) => (
            <ListRow
              key={e.transactionId}
              onClick={() => tx.open(e.transactionId)}
              title={e.description}
              subtitle={formatDate(e.date)}
              value={<span className="num">{formatNumber(e.increase - e.decrease)}</span>}
            />
          ))}
          {entries.data.total > entries.data.items.length && (
            <p className="px-4 py-2 text-caption text-muted">{entries.data.total - entries.data.items.length} more in Explore</p>
          )}
        </div>
      )}
    </>
  )
}

export function Reports() {
  const [params, setParams] = useSearchParams()
  const id = params.get('report')
  const meta = NATIVE.find((r) => r.id === id)
  return meta ? <ReportView key={meta.id} meta={meta} params={params} setParams={setParams} /> : <ReportList />
}

function ReportView({
  meta,
  params,
  setParams,
}: {
  meta: (typeof NATIVE)[number]
  params: URLSearchParams
  setParams: ReturnType<typeof useSearchParams>[1]
}) {
  const mobile = useIsMobile()
  const account = useDetailParam('peek')
  const txOpen = useDetailParam('tx')
  const period = usePeriod(params)
  const compare = params.get('compare') ?? 'NONE'
  const change = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    setParams(next, { replace: true, preventScrollReset: true })
  }
  const asOf = AS_OF.includes(meta.id)
  const end = period.to > today() ? today() : period.to
  const url = `/api/numa/reports/${meta.id}?${asOf ? `asOf=${end}` : `from=${period.from}&to=${period.to}`}&compare=${compare}`
  const query = useQuery({ queryKey: ['report', url], queryFn: () => api<Report>(url), placeholderData: (p) => p })
  const data = query.data
  const [closed, setClosed] = useState<string[]>([])
  const trial = meta.id === 'trial-balance'
  const comparing = !trial && !!data?.compare
  const columns = trial || comparing ? 'grid-cols-[minmax(0,1fr)_6rem_6rem] md:grid-cols-[minmax(0,1fr)_10rem_10rem]' : 'grid-cols-[minmax(0,1fr)_auto]'
  const when = (from: string | null, to: string) => (from ? rangeText(from, to) : formatDate(to))
  const figure = (value: number | null, muted?: boolean) => (
    <span className={cn('num text-right whitespace-nowrap max-md:text-caption', muted && 'text-muted')}>{value === null ? '' : formatNumber(value)}</span>
  )

  const rows = (section: Report['sections'][number]) => {
    const out: React.ReactNode[] = []
    let hiddenBelow: number | null = null
    withoutTop(section.rows).forEach((row, i) => {
      if (hiddenBelow !== null && row.level > hiddenBelow) return
      hiddenBelow = null
      const key = row.accountId ?? `${section.key}-${i}`
      const isClosed = closed.includes(key)
      if (row.isTotal && isClosed) hiddenBelow = row.level
      const click = row.isTotal ? () => setClosed(isClosed ? closed.filter((x) => x !== key) : [...closed, key]) : row.accountId ? () => account.open(row.accountId!) : undefined
      const Caret = isClosed ? CaretRight : CaretDown
      out.push(
        <button
          key={key}
          type="button"
          disabled={!click}
          aria-expanded={row.isTotal ? !isClosed : undefined}
          onClick={click}
          className={cn(
            'press-row grid min-h-11 w-full items-center gap-3 border-t border-line px-4 py-2 text-left md:min-h-9 print:min-h-0 print:py-1',
            columns,
            row.isTotal && 'font-semibold',
            !!row.accountId && account.id === row.accountId && !row.isTotal && 'bg-primary-soft',
          )}
        >
          <span className="flex min-w-0 items-center gap-1.5" style={{ paddingLeft: row.level * (mobile ? 8 : 16) }}>
            {row.isTotal && <Caret size={12} weight="bold" className="shrink-0 text-muted print:hidden" />}
            <span className="min-w-0 break-words">{row.name}</span>
          </span>
          {trial ? (
            <>
              {figure(row.debit || null)}
              {figure(row.credit || null)}
            </>
          ) : (
            <>
              {figure(row.amount)}
              {comparing && figure(row.compareAmount, true)}
            </>
          )}
        </button>,
      )
    })
    return out
  }

  return (
    <>
      <style>{PRINT_CSS}</style>
      <BackLink to="/insights/reports">All reports</BackLink>
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <PeriodPicker value={period} onChange={change} />
        {!trial && (
          <Segmented
            label="Compare with"
            value={compare}
            onChange={(v) => change({ compare: v === 'NONE' ? null : v })}
            options={[
              { value: 'NONE', label: 'No compare' },
              { value: 'PREVIOUS', label: 'Before' },
              { value: 'LAST_YEAR', label: 'Last year' },
            ]}
            className="max-md:w-full"
          />
        )}
        <div className="flex gap-2 md:ml-auto">
          {data?.exports.pdf && (
            <Button variant="secondary" asChild>
              <a href={data.exports.pdf}>
                <FilePdf size={18} /> PDF
              </a>
            </Button>
          )}
          {data?.exports.excel && (
            <Button variant="secondary" asChild>
              <a href={data.exports.excel}>
                <FileXls size={18} /> Excel
              </a>
            </Button>
          )}
          {data?.exports.pdf && !comparing ? (
            <Button variant="secondary" asChild>
              <a href={data.exports.pdf.replace('/export/pdf', '/print')} target="_blank" rel="noreferrer">
                <Printer size={18} /> Print
              </a>
            </Button>
          ) : (
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer size={18} /> Print
            </Button>
          )}
        </div>
      </div>

      <div className="mb-3 px-1">
        <h2 className="text-section">{meta.name}</h2>
        {data && (
          <p className="num text-caption text-muted">
            {when(data.from, data.to)}
            {comparing && `, compared with ${when(data.compare!.from, data.compare!.to)}`} · Rupiah
          </p>
        )}
      </div>

      {query.isError ? (
        <Group>
          <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        </Group>
      ) : !data ? (
        <Group>
          <SkeletonRows rows={8} />
        </Group>
      ) : (
        <div className="max-w-3xl">
          {data.balanced === false && (
            <p role="alert" className="mb-3 rounded-md bg-warn-soft px-3 py-2 text-caption text-warn">
              The two sides are not the same. Ask your accountant to check the books.
            </p>
          )}
          {data.sections.every((s) => s.rows.length === 0) && data.totals.every((t) => !t.amount) && (
            <Group className="mb-4">
              <EmptyState title="No entries in this period" body="Choose another period." />
            </Group>
          )}
          {data.sections
            .filter((s) => s.rows.length > 0)
            .map((s) => (
              <Group key={s.key} className="mb-4 overflow-hidden">
                <div className={cn('grid items-baseline gap-3 px-4 py-3', columns)}>
                  <h3 className="text-section">{s.label}</h3>
                  {trial ? (
                    <>
                      <span className="text-right text-caption text-muted">Debit</span>
                      <span className="text-right text-caption text-muted">Credit</span>
                    </>
                  ) : (
                    comparing && (
                      <>
                        <span className="text-right text-caption text-muted">Now</span>
                        <span className="text-right text-caption text-muted">{compare === 'PREVIOUS' ? 'Before' : 'Last year'}</span>
                      </>
                    )
                  )}
                </div>
                {rows(s)}
              </Group>
            ))}
          <Group>
            {data.totals.map((t) => (
              <div key={t.key} className={cn('grid min-h-11 items-center gap-2 border-t border-line px-4 py-2 first:border-t-0', trial || comparing ? columns : 'grid-cols-[minmax(0,1fr)_auto]')}>
                <span className="font-semibold">{t.label}</span>
                {trial ? (
                  <>
                    <Money value={t.key === 'debit' ? t.amount : 0} className={cn('text-right', t.key !== 'debit' && 'invisible')} />
                    <Money value={t.key === 'credit' ? t.amount : 0} className={cn('text-right', t.key !== 'credit' && 'invisible')} />
                  </>
                ) : (
                  <>
                    <Money value={t.amount} className={cn('text-right text-section', comparing && 'max-md:text-caption')} />
                    {comparing && <Money value={t.compareAmount ?? 0} muted className="text-right max-md:text-caption" />}
                  </>
                )}
              </div>
            ))}
          </Group>
        </div>
      )}
      {/* The entry panel replaces the account panel, then comes back to it. */}
      <DetailPanel param="peek" title="Account">
        {(peek) => (txOpen.id ? null : <Peek key={peek} id={peek} from={data?.from ?? null} to={data?.to ?? end} />)}
      </DetailPanel>
    </>
  )
}
