import { useMutation, useQuery } from '@tanstack/react-query'
import { Check } from '@phosphor-icons/react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { DateField, ErrorState, Field, FormSheet, Group, ListRow, Section, SkeletonChart, SkeletonRows, StatusDot } from '@/components/kit'
import { InOutBars } from '@/components/kit/charts'
import { Button } from '@/components/ui/button'
import { fieldStyles, Input } from '@/components/ui/input'
import { today, useRefresh } from '@/features/sales/shared/data'
import { api } from '@/lib/api'
import { formatDate, formatDay, formatNumber } from '@/lib/format'
import { useSession } from '@/lib/session'
import { cn } from '@/lib/utils'
import { rememberTool, toolGroups } from '../preferences/tools-data'
import { type Deadline, explain, type Filing, shortMonth, STATUS, type TaxMonth, type TaxOverview } from './data'

function DoneForm({ deadline, onClose }: { deadline: Deadline; onClose: () => void }) {
  const refresh = useRefresh()
  const [date, setDate] = useState(today())
  const [reference, setReference] = useState('')
  const save = useMutation({
    mutationFn: () =>
      api(`/api/numa/taxes/deadlines/${deadline.deadlineId}/complete`, {
        method: 'POST',
        body: { year: deadline.year, month: deadline.month, completedDate: date, referenceNumber: reference.trim() || null },
      }),
    onSuccess: async () => {
      await refresh()
      toast.success('Marked as done')
      onClose()
    },
  })
  return (
    <FormSheet
      open
      onOpenChange={(o) => !o && onClose()}
      title="Mark as done"
      submitLabel="Mark as done"
      busy={save.isPending}
      error={save.error?.message}
      onSubmit={() => save.mutate()}
    >
      <p className="text-muted">{explain(deadline).text}</p>
      <Field label="Done on">{(id) => <DateField id={id} value={date} onChange={setDate} />}</Field>
      <Field label="Reference number (optional)" hint="For example the NTPN or BPE number.">
        {(id) => <Input id={id} value={reference} onChange={(e) => setReference(e.target.value)} />}
      </Field>
    </FormSheet>
  )
}

function ToDo({ deadlines }: { deadlines: Deadline[] }) {
  const { can, session } = useSession()
  const refresh = useRefresh()
  const [marking, setMarking] = useState<Deadline | null>(null)
  const [showDone, setShowDone] = useState(false)
  const [all, setAll] = useState(false)
  const manage = can('TAX_CALENDAR_MANAGE')
  // A company that is not PKP has no PPN dates.
  const mine = deadlines.filter((d) => session?.company?.isPkp !== false || !d.name.endsWith('PPN'))
  const open = mine.filter((d) => !d.completed).sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.dueDate.localeCompare(b.dueDate))
  const done = mine.filter((d) => d.completed)
  const undo = useMutation({
    mutationFn: (id: string) => api(`/api/numa/taxes/completions/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await refresh()
      toast.success('Marked as not done')
    },
    onError: (e) => toast.error(e.message),
  })
  const row = (d: Deadline) => {
    const words = explain(d)
    return (
      <li key={`${d.deadlineId}-${d.year}-${d.month}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <div className="min-w-0 flex-1 basis-64">
          <p className="flex flex-wrap items-center gap-x-3">
            <span className="text-row">{words.title}</span>
            {d.completed ? (
              <StatusDot tone="good">Done {d.completedDate && formatDay(d.completedDate)}</StatusDot>
            ) : d.overdue ? (
              <StatusDot tone="bad">Overdue</StatusDot>
            ) : (
              <StatusDot tone={d.dueSoon ? 'warn' : 'neutral'}>Due {formatDay(d.dueDate)}</StatusDot>
            )}
          </p>
          <p className="text-caption text-muted">{d.completed && d.referenceNumber ? `Reference ${d.referenceNumber}` : words.text}</p>
        </div>
        {manage &&
          (d.completed ? (
            <Button variant="ghost" size="sm" disabled={undo.isPending} onClick={() => d.completionId && undo.mutate(d.completionId)}>
              Undo
            </Button>
          ) : (
            <Button variant="secondary" size="sm" className="max-md:h-10" onClick={() => setMarking(d)}>
              <Check size={14} weight="bold" /> Mark as done
            </Button>
          ))}
      </li>
    )
  }
  return (
    <Section title="What to do next">
      <Group>
        {open.length === 0 ? <p className="px-4 py-4 text-muted">All tax dates are done.</p> : <ul className="divide-y divide-line">{(all ? open : open.slice(0, Math.max(5, open.filter((d) => d.overdue).length))).map(row)}</ul>}
        {!all && open.length > Math.max(5, open.filter((d) => d.overdue).length) && (
          <Button variant="link" className="w-full border-t border-line" onClick={() => setAll(true)}>
            Show all {open.length}
          </Button>
        )}
        {done.length > 0 && (
          <>
            <Button variant="link" className="w-full border-t border-line" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
              {showDone ? 'Hide done' : `Show done (${done.length})`}
            </Button>
            {showDone && <ul className="divide-y divide-line border-t border-line">{done.map(row)}</ul>}
          </>
        )}
      </Group>
      {marking && <DoneForm deadline={marking} onClose={() => setMarking(null)} />}
    </Section>
  )
}

function MonthTable({ months, columns }: { months: TaxMonth[]; columns: { label: string; value: (m: TaxMonth) => number }[] }) {
  const cols = columns.length === 2 ? 'grid-cols-[3.5rem_1fr_1fr]' : 'grid-cols-[3rem_1fr_1fr_1fr]'
  const line = (key: string, label: string, values: number[], strong?: boolean) => (
    <div key={key} role="row" className={cn('grid gap-2 border-t border-line px-4 py-2 max-md:text-caption', cols, strong && 'font-semibold')}>
      <span role="cell">{label}</span>
      {values.map((v, i) => (
        <span key={i} role="cell" className={cn('num text-right', !v && 'text-muted')}>
          {formatNumber(v)}
        </span>
      ))}
    </div>
  )
  return (
    <div role="table">
      <div role="row" className={cn('grid items-end gap-2 border-t border-line px-4 py-2 text-caption text-muted', cols)}>
        <span role="columnheader">Month</span>
        {columns.map((c) => (
          <span key={c.label} role="columnheader" className="text-right">
            {c.label}
          </span>
        ))}
      </div>
      {months.map((m) => line(m.month, shortMonth(m.month), columns.map((c) => c.value(m))))}
      {line('total', 'Total', columns.map((c) => months.reduce((sum, m) => sum + c.value(m), 0)), true)}
    </div>
  )
}

export function Overview() {
  const { can, session } = useSession()
  const [params, setParams] = useSearchParams()
  const thisYear = new Date().getFullYear()
  const year = Number(params.get('year')) || thisYear
  const query = useQuery({
    queryKey: ['taxes', year],
    queryFn: () => api<TaxOverview>(`/api/numa/taxes/overview?year=${year}`),
    placeholderData: (p) => p,
  })
  const filings = useQuery({
    queryKey: ['filings', year],
    queryFn: () => api<Filing[]>(`/api/tax-filings?year=${year}`),
    enabled: can('TAX_CALENDAR_VIEW'),
  })
  const tools = toolGroups(can).filter((g) => g.slug === 'monthly-tax' || g.slug === 'yearly-tax')

  if (query.isError)
    return (
      <Group>
        <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
      </Group>
    )
  const data = query.data
  if (!data)
    return (
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Group>
          <SkeletonRows rows={6} />
        </Group>
        <Group>
          <SkeletonChart height={120} />
        </Group>
      </div>
    )
  const ppn = session?.company?.isPkp || data.months.some((m) => m.ppnIn || m.ppnOut)

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0">
        <ToDo deadlines={data.deadlines} />
        <Section
          title="PPh Final per month"
          action={
            <select
              aria-label="Year"
              value={year}
              onChange={(e) => setParams({ year: e.target.value }, { replace: true, preventScrollReset: true })}
              className={cn(fieldStyles, 'h-9 w-28 md:h-8')}
            >
              {[0, 1, 2, 3, 4].map((back) => (
                <option key={back} value={thisYear - back}>
                  {thisYear - back}
                </option>
              ))}
            </select>
          }
        >
          <Group>
            <div className="p-4 md:p-5">
              <InOutBars
                keys={['out']}
                names={{ in: '', out: 'PPh Final in the books' }}
                data={data.months.map((m) => ({ month: m.month, in: 0, out: m.bookedPphFinal }))}
                height={140}
              />
              <p className="mt-2 text-caption text-muted">
                Customer payments are the payments recorded on invoices. Money you recorded without an invoice is not in that column, so it
                is not the full base of the tax.
              </p>
            </div>
            <MonthTable
              months={data.months}
              columns={[
                { label: 'Customer payments', value: (m) => m.invoicePaymentsReceived },
                { label: 'PPh Final in the books', value: (m) => m.bookedPphFinal },
              ]}
            />
          </Group>
        </Section>
        <Section title="PPN">
          <Group>
            {ppn ? (
              <MonthTable
                months={data.months}
                columns={[
                  { label: 'PPN on sales', value: (m) => m.ppnOut },
                  { label: 'PPN on purchases', value: (m) => m.ppnIn },
                  { label: 'To pay (−: refund)', value: (m) => m.ppnNet },
                ]}
              />
            ) : (
              <p className="px-4 py-4 text-muted">PPN does not apply: your company is not PKP and has no PPN entries in {year}.</p>
            )}
          </Group>
        </Section>
      </div>
      <div className="min-w-0">
        {can('TAX_CALENDAR_VIEW') && (
          <Section title={`Filings for ${year}`}>
            <Group>
              {filings.isPending ? (
                <SkeletonRows rows={2} />
              ) : filings.isError ? (
                <ErrorState message={filings.error.message} onRetry={() => void filings.refetch()} />
              ) : (
                <>
                  {(Object.keys(STATUS) as (keyof typeof STATUS)[]).map((s) => {
                    const n = filings.data.filter((f) => f.status === s).length
                    return n ? <ListRow key={s} title={STATUS[s].word} value={n} /> : null
                  })}
                  <ListRow
                    to="/taxes/filings"
                    title={filings.data.length ? 'See all filings' : 'No filings recorded'}
                    subtitle={filings.data.length ? undefined : 'Record each tax report you sent.'}
                    chevron
                  />
                </>
              )}
            </Group>
          </Section>
        )}
        {tools.map((g) => (
          <Section key={g.slug} title={`${g.title} tools`}>
            <Group onClickCapture={(e) => rememberTool((e.target as Element).closest('a')?.getAttribute('href') ?? '')}>
              {g.rows.map((r) => (
                // A plain link: the tools are server pages.
                <ListRow key={r.href} href={r.href} title={r.name} chevron className="min-h-11" />
              ))}
            </Group>
          </Section>
        ))}
        {data.deadlines.length > 0 && <p className="px-1 text-caption text-muted">Tax dates show last month and this month. Today is {formatDate(today())}.</p>}
      </div>
    </div>
  )
}
