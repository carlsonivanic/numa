import { useMutation, useQueries, useQuery } from '@tanstack/react-query'
import { Plus } from '@phosphor-icons/react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { toast } from 'sonner'
import {
  ConfirmDialog, DateField, DetailPanel, EmptyState, ErrorState, Field, FormSheet, Group, KeyValue, ListRow, Money, MoneyInput, Section,
  Segmented, SkeletonRows, StatusDot, type Tone, useDetailParam,
} from '@/components/kit'
import { Button } from '@/components/ui/button'
import { fieldStyles, Input } from '@/components/ui/input'
import { addDays, today, usable, useAccounts, useOpenKey, useRefresh } from '@/features/sales/shared/data'
import { api, ApiError } from '@/lib/api'
import { formatDate, formatRp } from '@/lib/format'
import { useSession } from '@/lib/session'
import type { Page } from '@/lib/types'

const EVERY = { DAILY: 'Every day', WEEKLY: 'Every week', MONTHLY: 'Every month', QUARTERLY: 'Every 3 months', YEARLY: 'Every year' }
type Frequency = keyof typeof EVERY
const STATE: Record<string, [string, Tone]> = { ACTIVE: ['Active', 'good'], PAUSED: ['Paused', 'warn'], COMPLETED: ['Ended', 'neutral'], CANCELLED: ['Cancelled', 'neutral'] }
const state = (s: string) => <StatusDot tone={STATE[s]?.[1]}>{STATE[s]?.[0] ?? s}</StatusDot>

interface Recurring {
  id: string
  name: string
  description: string
  amount: number
  templateName: string
  frequency: Frequency
  startDate: string
  endDate: string | null
  nextRunDate: string
  status: string
  autoPost: boolean
  totalRuns: number
}
interface RecurringDetail {
  recurring: Recurring
  runs: { scheduledDate: string; status: string; transactionId: string | null; error: string | null }[]
  upcoming: string[]
}
interface Template {
  id: string
  name: string
  lines: { id?: string; lineOrder: number; position: 'DEBIT' | 'CREDIT'; accountId: string | null; accountHint: string | null; description: string | null }[]
}
interface Schedule {
  id: string
  code: string
  name: string
  scheduleType: string
  sourceAccountName: string
  targetAccountName: string
  totalAmount: number
  periodAmount: number
  startDate: string
  endDate: string
  totalPeriods: number
  completedPeriods: number
  remainingAmount: number
  status: string
  entries: { id: string; periodNumber: number; periodEnd: string; amount: number; status: string }[] | null
}

export function Scheduled() {
  const { can } = useSession()
  const [params, setParams] = useSearchParams()
  const views = [
    ...(can('RECURRING_VIEW') ? [{ value: 'repeat', label: 'Repeating' }] : []),
    ...(can('AMORTIZATION_VIEW') ? [{ value: 'spread', label: 'Spread over months' }] : []),
  ]
  const view = views.find((v) => v.value === params.get('tab'))?.value ?? views[0]?.value
  return (
    <>
      {views.length > 1 && (
        <Segmented label="Kind of schedule" options={views} value={view} onChange={(tab) => setParams({ tab })} className="mb-4 md:w-96" />
      )}
      {view === 'spread' ? <Spread /> : <Repeating />}
    </>
  )
}

function Loading({ error, retry }: { error: Error | null; retry: () => void }) {
  return <Group>{error ? <ErrorState message={error.message} onRetry={retry} /> : <SkeletonRows rows={4} />}</Group>
}

// ---------- repeating entries ----------

function Repeating() {
  const { can } = useSession()
  const detail = useDetailParam('repeat')
  const [creating, setCreating] = useState(false)
  const key = useOpenKey(creating)
  const list = useQuery({ queryKey: ['recurring'], queryFn: () => api<Page<Recurring>>('/api/numa/recurring?size=200') })
  const button = can('RECURRING_CREATE') && (
    <Button onClick={() => setCreating(true)}>
      <Plus size={16} weight="bold" /> New repeating entry
    </Button>
  )
  return (
    <>
      {!list.data ? (
        <Loading error={list.error} retry={() => void list.refetch()} />
      ) : !list.data.items.length ? (
        <Group>
          <EmptyState title="No repeating entries" body="Let Numa record costs that come back, such as rent or a subscription." action={button} />
        </Group>
      ) : (
        <>
          {button && <div className="mb-3 flex justify-end">{button}</div>}
          <Group>
            {list.data.items.map((r) => (
              <ListRow
                key={r.id}
                onClick={() => detail.open(r.id)}
                selected={detail.id === r.id}
                title={r.name}
                subtitle={`${EVERY[r.frequency]}${r.status === 'ACTIVE' ? ` · next ${formatDate(r.nextRunDate)}` : ''}`}
                value={<Money value={r.amount} />}
                meta={state(r.status)}
              />
            ))}
          </Group>
        </>
      )}
      <DetailPanel param="repeat" title="Repeating entry">
        {(id) => <RepeatDetail key={id} id={id} />}
      </DetailPanel>
      {key > 0 && <RepeatForm key={key} open={creating} onOpenChange={setCreating} />}
    </>
  )
}

function RepeatDetail({ id }: { id: string }) {
  const { can } = useSession()
  const refresh = useRefresh()
  const [ending, setEnding] = useState(false)
  const query = useQuery({ queryKey: ['recurring', id], queryFn: () => api<RecurringDetail>(`/api/numa/recurring/${id}`) })
  const act = useMutation({
    mutationFn: (action: 'pause' | 'resume' | 'complete') => api(`/api/numa/recurring/${id}/${action}`, { method: 'POST' }),
    onSuccess: async (_, action) => {
      await refresh()
      toast.success(action === 'pause' ? 'Paused' : action === 'resume' ? 'Started again' : 'Ended')
    },
    onError: (e) => toast.error(e.message),
  })
  if (!query.data) return query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : <SkeletonRows rows={4} />
  const { recurring: r, runs, upcoming } = query.data
  return (
    <div className="pb-2">
      <Money value={r.amount} size="hero" className="block" />
      <p className="text-section break-words">{r.name}</p>
      <div className="mt-1">{state(r.status)}</div>
      {can('RECURRING_EDIT') && r.status !== 'COMPLETED' && (
        <div className="mt-4 flex gap-2">
          <Button className="flex-1" disabled={act.isPending} onClick={() => act.mutate(r.status === 'ACTIVE' ? 'pause' : 'resume')}>
            {r.status === 'ACTIVE' ? 'Pause' : 'Start again'}
          </Button>
          <Button variant="secondary" onClick={() => setEnding(true)}>
            End
          </Button>
        </div>
      )}
      <KeyValue
        className="mt-4"
        items={[
          { label: 'How often', value: EVERY[r.frequency] },
          { label: 'Start', value: formatDate(r.startDate) },
          ...(r.endDate ? [{ label: 'End', value: formatDate(r.endDate) }] : []),
          { label: 'Template', value: r.templateName },
          { label: 'Saved to books', value: r.autoPost ? 'Automatically' : 'You check the draft first' },
        ]}
      />
      {upcoming.length > 0 && (
        <section className="mt-5">
          <h3 className="mb-1 text-section">Next dates</h3>
          <p className="num text-muted">{upcoming.map(formatDate).join(', ')}</p>
        </section>
      )}
      {runs.length > 0 && (
        <section className="mt-5">
          <h3 className="mb-1 text-section">Past runs</h3>
          <ul className="divide-y divide-line">
            {runs.map((run, i) => (
              <li key={i} className="flex justify-between gap-3 py-2">
                <span className="num">{formatDate(run.scheduledDate)}</span>
                <span className="text-right text-caption">
                  {run.status === 'SUCCESS' ? 'Recorded' : run.status === 'SKIPPED' ? 'Skipped' : `Failed: ${run.error ?? ''}`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ConfirmDialog
        open={ending}
        onOpenChange={setEnding}
        destructive
        title="End this repeating entry?"
        description="Numa makes no more entries from it. You cannot start it again."
        confirmLabel="End"
        onConfirm={() => act.mutateAsync('complete')}
      />
    </div>
  )
}

function RepeatForm({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const refresh = useRefresh()
  const accounts = useAccounts()
  const templates = useQuery({ queryKey: ['templates'], queryFn: () => api<Template[]>('/api/templates') })
  const [templateId, setTemplateId] = useState('')
  const [name, setName] = useState('')
  const [amount, setAmount] = useState<number | null>(null)
  const [frequency, setFrequency] = useState<Frequency>('MONTHLY')
  const [startDate, setStart] = useState(() => addDays(today(), 1))
  const [endDate, setEnd] = useState('')
  const [autoPost, setAutoPost] = useState(true)
  const [mappings, setMappings] = useState<Record<string, string>>({})
  const [tried, setTried] = useState(false)
  const template = templates.data?.find((t) => t.id === templateId)
  // Lines without a fixed account need one.
  const detail = useQuery({ queryKey: ['templates', templateId], enabled: !!templateId, queryFn: () => api<Template>(`/api/templates/${templateId}`) })
  const open_ = (detail.data?.lines ?? []).filter((l) => !l.accountId && l.id)
  const missing = !name.trim() || !amount || !templateId || open_.some((l) => !mappings[l.id!])

  const save = useMutation({
    mutationFn: () => {
      const day = new Date(`${startDate}T00:00:00`)
      return api('/api/numa/recurring', {
        method: 'POST',
        body: {
          name: name.trim(),
          description: name.trim(),
          templateId,
          amount,
          frequency,
          dayOfMonth: ['MONTHLY', 'QUARTERLY', 'YEARLY'].includes(frequency) ? day.getDate() : undefined,
          dayOfWeek: frequency === 'WEEKLY' ? day.getDay() || 7 : undefined,
          startDate,
          endDate: endDate || undefined,
          skipWeekends: false,
          autoPost,
          accountMappings: Object.fromEntries(open_.map((l) => [l.id!, mappings[l.id!]])),
        },
      })
    },
    onSuccess: async () => {
      await refresh()
      toast.success('Repeating entry made')
      onOpenChange(false)
    },
  })
  const fields = save.error instanceof ApiError ? save.error.fieldErrors : {}

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title="New repeating entry"
      submitLabel="Create"
      busy={save.isPending}
      error={save.error?.message ?? templates.error?.message ?? (tried && missing ? 'Fill in the name, the amount, the template and its accounts.' : null)}
      dirty={!save.isSuccess && (name !== '' || amount !== null)}
      onSubmit={() => {
        setTried(true)
        if (!missing) save.mutate()
      }}
    >
      <Field label="Amount" error={fields.amount}>
        {(id) => <MoneyInput id={id} big autoFocus value={amount} onChange={setAmount} />}
      </Field>
      <Field label="Name" error={fields.name}>
        {(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} placeholder="For example: office rent" maxLength={100} />}
      </Field>
      <Field label="Template" hint="The template says which accounts the entry uses.">
        {(id) => (
          <select id={id} value={templateId} onChange={(e) => setTemplateId(e.target.value)} className={fieldStyles}>
            <option value="">Choose</option>
            {templates.data?.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        )}
      </Field>
      {template &&
        open_.map((line) => (
          <Field key={line.id} label={line.accountHint ?? (line.position === 'DEBIT' ? 'Account to debit' : 'Account to credit')}>
            {(id) => (
              <select id={id} value={mappings[line.id!] ?? ''} onChange={(e) => setMappings({ ...mappings, [line.id!]: e.target.value })} className={fieldStyles}>
                <option value="">Choose</option>
                {usable(accounts.data ?? []).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
        ))}
      <Field label="How often">
        {(id) => (
          <select id={id} value={frequency} onChange={(e) => setFrequency(e.target.value as Frequency)} className={fieldStyles}>
            {Object.entries(EVERY).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        )}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="First date" error={fields.startDate}>
          {(id) => <DateField id={id} value={startDate} onChange={setStart} />}
        </Field>
        <Field label="End date" hint="Optional" error={fields.endDate}>
          {(id) => <DateField id={id} value={endDate} onChange={setEnd} min={startDate} />}
        </Field>
      </div>
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" checked={autoPost} onChange={(e) => setAutoPost(e.target.checked)} className="size-5 accent-primary" />
        Save to books automatically
      </label>
    </FormSheet>
  )
}

// ---------- spread over months ----------

const SCHEDULES = '/api/amortization/schedules'
const TYPES = [
  ['PREPAID_EXPENSE', 'A cost you paid ahead'],
  ['UNEARNED_REVENUE', 'Money a customer paid ahead'],
  ['INTANGIBLE_ASSET', 'Software or a licence you own'],
  ['ACCRUED_REVENUE', 'Income you did not bill yet'],
]
const dueOf = (s: Schedule) => (s.entries ?? []).filter((e) => e.status === 'PENDING' && e.periodEnd <= today())
const nextOf = (s: Schedule) => (s.entries ?? []).find((e) => e.status === 'PENDING')

/** One entry at a time: the server's "post all" also books months that did not happen yet. */
async function postDue(schedules: Schedule[]) {
  let count = 0
  for (const s of schedules) {
    for (const entry of dueOf(s)) {
      await api(`${SCHEDULES}/${s.id}/entries/${entry.id}/post`, { method: 'POST' })
      count++
    }
  }
  toast.success(`${count} ${count === 1 ? 'entry' : 'entries'} saved to books`)
}

function Spread() {
  const { can } = useSession()
  const refresh = useRefresh()
  const panel = useDetailParam('spread')
  const [creating, setCreating] = useState(false)
  const [posting, setPosting] = useState(false)
  const [old, setOld] = useState(false)
  const key = useOpenKey(creating)
  // shortcut: one request per active schedule for its next entry; add the next date to the list endpoint past about 100.
  const list = useQuery({ queryKey: ['spread'], queryFn: () => api<{ items: Schedule[] }>(`${SCHEDULES}?size=200`) })
  const active = list.data?.items.filter((s) => s.status === 'ACTIVE') ?? []
  const rest = list.data?.items.filter((s) => s.status !== 'ACTIVE') ?? []
  const details = useQueries({
    queries: active.map((s) => ({ queryKey: ['spread', s.id], queryFn: () => api<Schedule>(`${SCHEDULES}/${s.id}`) })),
  })
  const loaded = details.map((d) => d.data).filter((s): s is Schedule => !!s)
  const due = loaded.flatMap(dueOf)
  const sorted = active
    .map((s, i) => details[i]?.data ?? s)
    .sort((a, b) => (nextOf(a)?.periodEnd ?? '9').localeCompare(nextOf(b)?.periodEnd ?? '9'))
  const button = can('AMORTIZATION_CREATE') && (
    <Button variant={due.length ? 'secondary' : 'primary'} onClick={() => setCreating(true)}>
      <Plus size={16} weight="bold" /> New schedule
    </Button>
  )
  const row = (s: Schedule) => {
    const next = nextOf(s)
    const late = dueOf(s).length
    return (
      <ListRow
        key={s.id}
        onClick={() => panel.open(s.id)}
        selected={panel.id === s.id}
        title={<span title={s.name}>{s.name}</span>}
        subtitle={
          s.status !== 'ACTIVE' ? (
            STATE[s.status]?.[0]
          ) : (
            <>
              {s.completedPeriods} of {s.totalPeriods} done
              {next && (late ? <span className="font-semibold text-warn"> · {late} waiting</span> : ` · next ${formatDate(next.periodEnd)}`)}
            </>
          )
        }
        value={<Money value={s.periodAmount} />}
        meta={`${formatRp(s.remainingAmount)} left`}
      />
    )
  }

  if (!list.data) return <Loading error={list.error} retry={() => void list.refetch()} />
  return (
    <>
      {!list.data.items.length ? (
        <Group>
          <EmptyState title="Nothing is spread over months" body="Spread one large payment, such as a year of software, over the months that use it." action={button} />
        </Group>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="px-1 text-caption text-muted" aria-live="polite">
              {loaded.length < active.length ? 'Loading dates…' : due.length ? `${due.length} entries wait for you` : 'No entry waits for you'}
            </p>
            <div className="flex gap-2">
              {due.length > 0 && can('AMORTIZATION_POST') && <Button onClick={() => setPosting(true)}>Save all due to books</Button>}
              {button}
            </div>
          </div>
          {active.length > 0 && <Group>{sorted.map(row)}</Group>}
          {rest.length > 0 && (
            <Section className="mt-4">
              <Button variant="link" className="px-1" onClick={() => setOld(!old)}>
                {old ? 'Hide' : 'Show'} {rest.length} ended or cancelled
              </Button>
              {old && <Group>{rest.map(row)}</Group>}
            </Section>
          )}
        </>
      )}
      <DetailPanel param="spread" title="Spread over months">
        {(id) => <SpreadDetail key={id} id={id} />}
      </DetailPanel>
      {key > 0 && <SpreadForm key={key} open={creating} onOpenChange={setCreating} />}
      <ConfirmDialog
        open={posting}
        onOpenChange={setPosting}
        title={`Save ${due.length} entries to books?`}
        description={`${formatRp(due.reduce((sum, e) => sum + e.amount, 0))} moves into your profit and loss.`}
        confirmLabel="Save all"
        onConfirm={() => postDue(loaded).finally(refresh)}
      />
    </>
  )
}

function SpreadDetail({ id }: { id: string }) {
  const { can } = useSession()
  const refresh = useRefresh()
  const [cancelling, setCancelling] = useState(false)
  const query = useQuery({ queryKey: ['spread', id], queryFn: () => api<Schedule>(`${SCHEDULES}/${id}`) })
  const post = useMutation({
    mutationFn: (schedule: Schedule) => postDue([schedule]),
    onSettled: refresh,
    onError: (e) => toast.error(e.message),
  })
  const s = query.data
  if (!s) return query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : <SkeletonRows rows={4} />
  const due = dueOf(s)
  return (
    <div className="pb-2">
      <Money value={s.totalAmount} size="hero" className="block" />
      <p className="text-section break-words">{s.name}</p>
      <div className="mt-1">{state(s.status)}</div>
      <div className="mt-4 flex gap-2">
        {due.length > 0 && can('AMORTIZATION_POST') && (
          <Button className="flex-1" disabled={post.isPending} onClick={() => post.mutate(s)}>
            {post.isPending ? 'Saving…' : `Save ${due.length} due to books`}
          </Button>
        )}
        {s.status === 'ACTIVE' && can('AMORTIZATION_EDIT') && (
          <Button variant="ghost" className="text-bad" onClick={() => setCancelling(true)}>
            Cancel schedule
          </Button>
        )}
      </div>
      <KeyValue
        className="mt-4"
        items={[
          { label: 'From account', value: s.sourceAccountName },
          { label: 'To account', value: s.targetAccountName },
          { label: 'Period', value: `${formatDate(s.startDate)} to ${formatDate(s.endDate)}` },
          { label: 'Left', value: formatRp(s.remainingAmount) },
        ]}
      />
      <ul className="mt-4 divide-y divide-line">
        {s.entries?.map((e) => (
          <li key={e.id} className="flex items-center justify-between gap-3 py-2">
            <span className="num">{formatDate(e.periodEnd)}</span>
            <StatusDot className="ml-auto" tone={e.status === 'POSTED' ? 'good' : due.some((d) => d.id === e.id) ? 'warn' : 'neutral'}>
              {e.status === 'POSTED' ? 'In the books' : e.status === 'SKIPPED' ? 'Skipped' : due.some((d) => d.id === e.id) ? 'Waiting' : 'Later'}
            </StatusDot>
            <Money value={e.amount} className="w-28 text-right" />
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={cancelling}
        onOpenChange={setCancelling}
        destructive
        title="Cancel this schedule?"
        description="Entries in the books stay. The other months are not recorded."
        confirmLabel="Cancel schedule"
        cancelLabel="Keep it"
        onConfirm={async () => {
          await api(`${SCHEDULES}/${id}/cancel`, { method: 'POST' })
          await refresh()
          toast.success('Schedule cancelled')
        }}
      />
    </div>
  )
}

function SpreadForm({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const refresh = useRefresh()
  const accounts = useAccounts()
  const [name, setName] = useState('')
  const [type, setType] = useState('PREPAID_EXPENSE')
  const [source, setSource] = useState('')
  const [target, setTarget] = useState('')
  const [amount, setAmount] = useState<number | null>(null)
  const [startDate, setStart] = useState(() => `${today().slice(0, 7)}-01`)
  const [endDate, setEnd] = useState(() => `${Number(today().slice(0, 4))}-12-31`)
  const [frequency, setFrequency] = useState('MONTHLY')
  const [tried, setTried] = useState(false)
  const missing = !name.trim() || !amount || !source || !target || startDate >= endDate
  const save = useMutation({
    mutationFn: () =>
      api(SCHEDULES, {
        method: 'POST',
        body: {
          code: `SPREAD-${Date.now().toString(36).toUpperCase()}`,
          name: name.trim(),
          scheduleType: type,
          sourceAccountCode: source,
          targetAccountCode: target,
          totalAmount: amount,
          startDate,
          endDate,
          frequency,
        },
      }),
    onSuccess: async () => {
      await refresh()
      toast.success('Schedule made')
      onOpenChange(false)
    },
  })
  const account = (label: string, value: string, set: (v: string) => void) => (
    <Field label={label}>
      {(id) => (
        <select id={id} value={value} onChange={(e) => set(e.target.value)} className={fieldStyles}>
          <option value="">Choose</option>
          {usable(accounts.data ?? []).map((a) => (
            <option key={a.id} value={a.code}>
              {a.code} {a.name}
            </option>
          ))}
        </select>
      )}
    </Field>
  )
  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title="New schedule"
      submitLabel="Create"
      busy={save.isPending}
      error={save.error?.message ?? (tried && missing ? 'Fill in every field. The end date comes after the start date.' : null)}
      dirty={!save.isSuccess && (name !== '' || amount !== null)}
      onSubmit={() => {
        setTried(true)
        if (!missing) save.mutate()
      }}
    >
      <Field label="Total amount">{(id) => <MoneyInput id={id} big autoFocus value={amount} onChange={setAmount} />}</Field>
      <Field label="Name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} maxLength={255} placeholder="For example: domain for one year" />}</Field>
      <Field label="What is it?">
        {(id) => (
          <select id={id} value={type} onChange={(e) => setType(e.target.value)} className={fieldStyles}>
            {TYPES.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        )}
      </Field>
      {account('Where the amount is now', source, setSource)}
      {account('Where it goes each month', target, setTarget)}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Start">{(id) => <DateField id={id} value={startDate} onChange={setStart} />}</Field>
        <Field label="End">{(id) => <DateField id={id} value={endDate} onChange={setEnd} />}</Field>
      </div>
      <Field label="How often">
        {(id) => (
          <select id={id} value={frequency} onChange={(e) => setFrequency(e.target.value)} className={fieldStyles}>
            <option value="MONTHLY">Every month</option>
            <option value="QUARTERLY">Every 3 months</option>
          </select>
        )}
      </Field>
    </FormSheet>
  )
}
