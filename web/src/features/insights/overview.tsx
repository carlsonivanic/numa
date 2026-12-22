import { useQuery } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router'
import { BreakdownBars, EmptyState, ErrorState, Group, Money, Section, SkeletonChart, SkeletonRows } from '@/components/kit'
import { InOutBars } from '@/components/kit/charts'
import { api } from '@/lib/api'
import { PeriodPicker, usePeriod } from './period-picker'
import { monthRange, rangeText } from './period'

interface Top {
  id: string
  name: string
  amount: number
  count?: number
  quantity?: number
}
interface Data {
  income: number
  expense: number
  profit: number
  months: { month: string; income: number; expense: number; profit: number }[]
  topCustomers: Top[]
  topExpenseCategories: Top[]
  topProducts: Top[]
}

export function Overview() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const period = usePeriod(params)
  const change = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    setParams(next, { replace: true, preventScrollReset: true })
  }
  const query = useQuery({
    queryKey: ['insights', period.from, period.to],
    queryFn: () => api<Data>(`/api/numa/insights/overview?from=${period.from}&to=${period.to}`),
    placeholderData: (p) => p,
  })
  const data = query.data
  const explore = (id: string) => `/insights/explore?account=${id}&range=CUSTOM&from=${period.from}&to=${period.to}`

  const ranked = (title: string, items: Top[] | undefined, empty: string, open?: (id: string) => void) => (
    <Section title={title}>
      <Group className="p-4">
        {!items ? (
          <SkeletonRows rows={3} />
        ) : items.length === 0 ? (
          <EmptyState title={empty} className="py-6" />
        ) : (
          <BreakdownBars items={items.map((t) => ({ id: t.id, label: t.name, amount: t.amount }))} onSelect={open && ((id) => id && open(id))} />
        )}
      </Group>
    </Section>
  )

  return (
    <>
      <div className="mb-4">
        <PeriodPicker value={period} onChange={change} />
      </div>
      {query.isError ? (
        <Group>
          <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        </Group>
      ) : (
        <>
          <Section>
            <Group className="p-4 md:p-5">
              {!data ? (
                <SkeletonChart />
              ) : (
                <>
                  <p className="text-caption font-medium text-muted">
                    {data.profit < 0 ? 'Loss' : 'Profit'}, {rangeText(period.from, period.to)}
                  </p>
                  <Money value={data.profit} size="hero" className="block" />
                  <p className="mb-4 text-caption text-muted">
                    Income <Money value={data.income} className="text-ink" /> minus expenses <Money value={data.expense} className="text-ink" />
                  </p>
                  <InOutBars
                    names={{ in: 'Income', out: 'Expenses' }}
                    data={data.months.map((m) => ({ month: m.month, in: m.income, out: m.expense }))}
                    onSelect={(month) => {
                      if (!month) return
                      const r = monthRange(month)
                      void navigate(`/insights/reports?report=profit-loss&period=custom&from=${r.from}&to=${r.to}`)
                    }}
                  />
                  <p className="mt-2 text-caption text-muted">Choose a month to see its profit and loss.</p>
                </>
              )}
            </Group>
          </Section>
          <div className="grid items-start gap-x-6 lg:grid-cols-3">
            {ranked('Biggest expenses', data?.topExpenseCategories, 'No expenses in this period', (id) => void navigate(explore(id)))}
            {ranked('Top customers', data?.topCustomers, 'No invoices in this period', (id) => void navigate(`/sales/customers/${id}`))}
            {ranked('Top products', data?.topProducts, 'No products sold in this period')}
          </div>
        </>
      )}
    </>
  )
}
