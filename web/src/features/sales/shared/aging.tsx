import { useQuery } from '@tanstack/react-query'
import { CaretRight } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router'
import { AgeBar, type AgeKey, EmptyState, ErrorState, Group, Money, PageHeader, Section, SkeletonChart, SkeletonRows, StatusDot, Term, useDetailParam } from '@/components/kit'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { formatDate, formatRp } from '@/lib/format'
import type { Aging } from '@/lib/types'
import { cn } from '@/lib/utils'
import { PURCHASE_TABS, SALES_TABS, type Side, stageInfo, useAccounts } from './data'
import { docParam, DocPanel } from './doc-detail'

const inAge: Record<AgeKey, (days: number) => boolean> = {
  current: (d) => d === 0,
  d1_30: (d) => d >= 1 && d <= 30,
  d31_60: (d) => d >= 31 && d <= 60,
  d61_90: (d) => d >= 61 && d <= 90,
  over90: (d) => d > 90,
}

/** "Owed to you" and "You owe". */
export function AgingPage({ side, embedded }: { side: Side; /** Inside an account page: no header, no own panel. */ embedded?: boolean }) {
  const sales = side === 'sales'
  const kind = sales ? 'invoice' : 'bill'
  const detail = useDetailParam('doc')
  const [age, setAge] = useState<AgeKey | null>(null)
  const [expanded, setExpanded] = useState<string[]>([])
  const [all, setAll] = useState(false)
  const query = useQuery({ queryKey: [side, 'aging'], queryFn: () => api<Aging>(sales ? '/api/numa/receivables' : '/api/numa/payables') })
  const accounts = useAccounts()
  const account = accounts.data?.find((a) => a.role === (sales ? 'RECEIVABLE' : 'PAYABLE'))
  const data = query.data
  const title = sales ? 'Owed to you' : 'You owe'

  const parties = (data?.parties ?? [])
    .map((p) => {
      const documents = age ? p.documents.filter((d) => inAge[age](d.daysOverdue)) : p.documents
      return { ...p, documents, shown: documents.reduce((sum, d) => sum + d.balance, 0) }
    })
    .filter((p) => p.documents.length > 0)
  // Inside an account page the charts and entries come after, so the list starts short.
  const listed = embedded && !all ? parties.slice(0, 5) : parties

  return (
    <>
      {!embedded && <PageHeader title={sales ? 'Sales' : 'Purchases'} tabs={sales ? SALES_TABS : PURCHASE_TABS} />}
      {query.isError ? (
        <Group>
          <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        </Group>
      ) : !data ? (
        <>
          <Group className="mb-6">
            <SkeletonChart height={120} />
          </Group>
          <Group>
            <SkeletonRows rows={4} />
          </Group>
        </>
      ) : (
        <div className={cn('grid grid-cols-1 items-start gap-x-6', !embedded && 'lg:grid-cols-[22rem_minmax(0,1fr)]')}>
          <Section>
            <Group className="p-4 md:p-5">
              {/* The account page above already shows the total. */}
              {!embedded && (
                <>
                  <p className="text-caption font-medium text-muted">
                    <Term accounting={sales ? 'accounts receivable' : 'accounts payable'}>{title}</Term>
                  </p>
                  <Money value={data.total} size="hero" className="mb-3 block" />
                </>
              )}
              <AgeBar buckets={data.buckets} selected={age} onSelect={setAge} />
              {data.ledgerBalance != null && Math.abs(data.difference ?? 0) >= 1 && (
                <p className="mt-3 text-caption text-muted">
                  The books show {formatRp(data.ledgerBalance)}. The open {kind}s add up to {formatRp(data.total)}.{' '}
                  {!embedded && (
                    <Link className="font-medium text-primary" to={account ? `/insights/explore?account=${account.id}` : '/insights/explore'}>
                      See the entries
                    </Link>
                  )}
                </p>
              )}
            </Group>
          </Section>
          <Section>
            <Group>
              {parties.length === 0 ? (
                <EmptyState
                  title={age ? 'Nothing with this age' : sales ? 'Nobody owes you money' : 'You have nothing to pay'}
                  body={age ? 'Choose the age again to see all.' : `Open ${kind}s show here.`}
                />
              ) : (
                <ul className="divide-y divide-line">
                  {listed.map((p) => {
                    const open = expanded.includes(p.id)
                    return (
                      <li key={p.id}>
                        <button
                          type="button"
                          aria-expanded={open}
                          onClick={() => setExpanded(open ? expanded.filter((x) => x !== p.id) : [...expanded, p.id])}
                          className="press-row flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left"
                        >
                          <CaretRight size={14} weight="bold" className={cn('shrink-0 text-muted transition-transform', open && 'rotate-90')} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-row" title={p.name}>{p.name}</span>
                            <span className="block text-caption text-muted">
                              {p.documents.length} {p.documents.length === 1 ? kind : `${kind}s`}
                              {!age && p.overdue > 0 && <span className="text-bad">, {formatRp(p.overdue)} late</span>}
                            </span>
                          </span>
                          <Money value={p.shown} className="text-row" />
                        </button>
                        {open && (
                          <ul className="pb-2">
                            {p.documents.map((d) => {
                              const status = stageInfo(d.status)
                              const key = docParam(kind, d.id)
                              return (
                                <li key={d.id}>
                                  <button
                                    type="button"
                                    onClick={() => detail.open(key)}
                                    className={cn('press-row flex min-h-13 w-full items-center gap-3 py-2 pr-4 pl-11 text-left', detail.id === key && 'bg-primary-soft')}
                                  >
                                    <span className="min-w-0 flex-1">
                                      <span className="num block truncate">{d.number}</span>
                                      <span className="block truncate text-caption text-muted">
                                        {d.daysOverdue > 0 ? `${d.daysOverdue} ${d.daysOverdue === 1 ? 'day' : 'days'} late` : `Due ${formatDate(d.due)}`}
                                      </span>
                                    </span>
                                    <span className="flex shrink-0 flex-col items-end">
                                      <Money value={d.balance} />
                                      <StatusDot tone={status.tone}>{status.word}</StatusDot>
                                    </span>
                                  </button>
                                </li>
                              )
                            })}
                          </ul>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
              {listed.length < parties.length && (
                <Button variant="link" className="w-full border-t border-line" onClick={() => setAll(true)}>
                  Show all {parties.length}
                </Button>
              )}
            </Group>
          </Section>
        </div>
      )}
      {!embedded && <DocPanel />}
    </>
  )
}
