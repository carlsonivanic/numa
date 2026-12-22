import { useMutation, useQuery } from '@tanstack/react-query'
import { CaretLeft, CaretRight, CheckCircle, WarningCircle, XCircle } from '@phosphor-icons/react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { DetailPanel, ErrorState, Field, Group, KeyValue, ListRow, Section, SkeletonRows, StatusDot, useDetailParam } from '@/components/kit'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/input'
import { useRefresh } from '@/features/sales/shared/data'
import { api } from '@/lib/api'
import { formatDate, toISODate } from '@/lib/format'
import { useSession } from '@/lib/session'
import { monthName } from '../taxes/data'

interface Month {
  id: string
  year: number
  month: number
  status: 'OPEN' | 'MONTH_CLOSED' | 'TAX_FILED'
  monthClosedAt: string | null
  monthClosedBy: string | null
  taxFiledAt: string | null
  taxFiledBy: string | null
  notes: string | null
  drafts: number
}
interface Check {
  code: string
  title: string
  status: 'PASS' | 'WARNING' | 'NOT_APPLICABLE' | 'ERROR'
  message: string
}

const STATUS = {
  OPEN: { word: 'Open', tone: 'neutral' },
  MONTH_CLOSED: { word: 'Locked', tone: 'good' },
  TAX_FILED: { word: 'Tax filed', tone: 'primary' },
} as const

const useMonths = (year: number) => useQuery({ queryKey: ['months', year], queryFn: () => api<Month[]>(`/api/numa/periods?year=${year}`) })

function Checklist({ month }: { month: Month }) {
  const from = `${month.year}-${String(month.month).padStart(2, '0')}-01`
  const to = toISODate(new Date(month.year, month.month, 0))
  const checks = useQuery({ queryKey: ['close-checks', from], queryFn: () => api<{ checks: Check[] }>(`/api/close-checks?from=${from}&to=${to}`) })
  const item = (ok: 'yes' | 'warn' | 'no', title: string, text?: string, href?: string, key = title) => (
    <li key={key} className="flex gap-3 py-2.5">
      {ok === 'yes' ? (
        <CheckCircle size={20} weight="fill" aria-label="Done" className="shrink-0 text-good" />
      ) : ok === 'warn' ? (
        <WarningCircle size={20} weight="fill" aria-label="Look at this" className="shrink-0 text-warn" />
      ) : (
        <XCircle size={20} weight="fill" aria-label="Not done" className="shrink-0 text-bad" />
      )}
      <span className="min-w-0">
        <span className="block">{title}</span>
        {text && <span className="block text-caption text-muted">{text}</span>}
        {href && (
          <a href={href} className="text-caption font-semibold text-primary">
            Show them
          </a>
        )}
      </span>
    </li>
  )
  return (
    <>
      <h3 className="mt-5 text-section">Before you lock</h3>
      <ul className="divide-y divide-line">
        {month.drafts
          ? item('no', `${month.drafts} ${month.drafts === 1 ? 'entry is' : 'entries are'} not saved to books`, 'Save or delete them first.', `/money?status=DRAFT&from=${from}&to=${to}`)
          : item('yes', 'All entries are saved to books')}
        {checks.data?.checks
          .filter((c) => c.status !== 'NOT_APPLICABLE')
          .map((c) => item(c.status === 'PASS' ? 'yes' : 'warn', c.title, c.status === 'PASS' ? undefined : c.message, undefined, c.code))}
      </ul>
      {checks.isPending && <SkeletonRows rows={3} />}
      {checks.isError && <ErrorState message={checks.error.message} onRetry={() => void checks.refetch()} />}
      <a href={`/fiscal-periods/${month.id}`} className="text-caption font-semibold text-primary">
        See every check in detail
      </a>
    </>
  )
}

function MonthDetail({ id, year }: { id: string; year: number }) {
  const { can } = useSession()
  const refresh = useRefresh()
  const months = useMonths(year)
  const [note, setNote] = useState('')
  const act = useMutation({
    mutationFn: (action: 'close' | 'file-tax' | 'reopen') =>
      api(`/api/numa/periods/${id}/${action}`, { method: 'POST', body: action === 'reopen' ? { reason: note.trim() } : { notes: note.trim() || null } }),
    onSuccess: async (_, action) => {
      setNote('')
      await refresh()
      toast.success(action === 'close' ? 'Month locked' : action === 'file-tax' ? 'Marked as tax filed' : 'Month reopened')
    },
  })
  const m = months.data?.find((x) => x.id === id)
  if (!m) return <SkeletonRows rows={5} />
  const manage = can('FISCAL_PERIOD_MANAGE')
  return (
    <>
      <p className="text-section">
        {monthName(m.month)} {m.year}
      </p>
      <KeyValue
        className="mt-2"
        items={[
          { label: 'Status', value: <StatusDot tone={STATUS[m.status].tone}>{STATUS[m.status].word}</StatusDot> },
          ...(m.monthClosedAt ? [{ label: 'Locked', value: `${formatDate(m.monthClosedAt)} by ${m.monthClosedBy}` }] : []),
          ...(m.taxFiledAt ? [{ label: 'Tax filed', value: `${formatDate(m.taxFiledAt)} by ${m.taxFiledBy}` }] : []),
          ...(m.notes ? [{ label: 'Note', value: m.notes }] : []),
        ]}
      />
      {m.status === 'OPEN' && <Checklist month={m} />}
      {manage && (
        <div className="mt-4 flex flex-col gap-3">
          <Field
            label={m.status === 'OPEN' ? 'Note (optional)' : 'Reason to reopen, or a note'}
            hint={m.status === 'OPEN' ? 'A locked month takes no new or changed entries.' : undefined}
          >
            {(fid) => <Textarea id={fid} value={note} onChange={(e) => setNote(e.target.value)} />}
          </Field>
          {act.error && (
            <p role="alert" className="text-caption text-bad">
              {act.error.message}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {m.status === 'OPEN' && (
              <Button disabled={act.isPending || m.drafts > 0} onClick={() => act.mutate('close')}>
                Lock month
              </Button>
            )}
            {m.status === 'MONTH_CLOSED' && (
              <Button disabled={act.isPending} onClick={() => act.mutate('file-tax')}>
                Mark tax as filed
              </Button>
            )}
            {m.status !== 'OPEN' && (
              <Button variant="secondary" disabled={act.isPending || !note.trim()} onClick={() => act.mutate('reopen')}>
                Reopen month
              </Button>
            )}
          </div>
        </div>
      )}
    </>
  )
}

export function Months() {
  const { can } = useSession()
  const refresh = useRefresh()
  const detail = useDetailParam('month')
  const [params, setParams] = useSearchParams()
  const thisYear = new Date().getFullYear()
  const year = Number(params.get('year')) || thisYear
  const months = useMonths(year)
  const make = useMutation({
    mutationFn: () => api(`/api/numa/periods/generate-year?year=${year}`, { method: 'POST' }),
    onSuccess: () => refresh(),
    onError: (e) => toast.error(e.message),
  })
  const go = (next: number) => setParams({ year: String(next) }, { replace: true })
  return (
    <div className="max-w-2xl">
      <div className="mb-3 flex items-center justify-center gap-4 md:justify-start">
        <Button variant="ghost" size="icon" aria-label="Year before" onClick={() => go(year - 1)}>
          <CaretLeft size={18} weight="bold" />
        </Button>
        <p className="num text-section" aria-live="polite">
          {year}
        </p>
        <Button variant="ghost" size="icon" aria-label="Year after" disabled={year > thisYear} onClick={() => go(year + 1)}>
          <CaretRight size={18} weight="bold" />
        </Button>
      </div>
      <Group>
        {months.isError ? (
          <ErrorState message={months.error.message} onRetry={() => void months.refetch()} />
        ) : !months.data ? (
          <SkeletonRows rows={12} />
        ) : (
          months.data.map((m) => (
            <ListRow
              key={m.id}
              onClick={() => detail.open(m.id)}
              selected={detail.id === m.id}
              title={monthName(m.month)}
              subtitle={m.drafts ? `${m.drafts} ${m.drafts === 1 ? 'draft' : 'drafts'}` : undefined}
              value={<StatusDot tone={STATUS[m.status].tone}>{STATUS[m.status].word}</StatusDot>}
              chevron
            />
          ))
        )}
        {months.data && months.data.length < 12 && (
          <div className="flex flex-col items-center gap-3 px-4 py-6 text-center">
            {months.data.length === 0 && <p className="text-muted">{year} has no months yet.</p>}
            {can('FISCAL_PERIOD_MANAGE') && (
              <Button variant="soft" disabled={make.isPending} onClick={() => make.mutate()}>
                Make the months of {year}
              </Button>
            )}
          </div>
        )}
      </Group>
      {can('TAX_REPORT_VIEW', 'FISCAL_PERIOD_MANAGE') && (
        <Section className="mt-6">
          <Group>
            <ListRow href="/reports/fiscal-closing" title="Year-end closing" subtitle="Close a year after December is locked. This page is in Indonesian." chevron />
          </Group>
        </Section>
      )}
      <DetailPanel param="month" title="Month">
        {(id) => <MonthDetail key={id} id={id} year={year} />}
      </DetailPanel>
    </div>
  )
}
