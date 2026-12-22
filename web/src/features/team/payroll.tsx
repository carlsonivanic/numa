import { useMutation, useQuery } from '@tanstack/react-query'
import { CalendarCheck, Plus, Wallet } from '@phosphor-icons/react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { type Column, ConfirmDialog, DataList, EmptyState, Field, FormSheet, Money, PageHeader, StatusDot } from '@/components/kit'
import { Button } from '@/components/ui/button'
import { fieldStyles, Input } from '@/components/ui/input'
import { today, useOpenKey, useRefresh } from '@/features/sales/shared/data'
import { api, ApiError } from '@/lib/api'
import { formatRp } from '@/lib/format'
import { useSession } from '@/lib/session'
import { TEAM_TABS } from './data'
import { monthName, type Run, RUN_STATUS, useTemplateMissing } from './pay-data'
import { PayInputs, TemplateWarning } from './pay-parts'

interface Schedule {
  dayOfMonth: number
  baseSalary: number
  jkkRiskClass: number
  autoCalculate: boolean
  autoApprove: boolean
  active: boolean
}

function NewRun({ open, onClose, lastBase }: { open: boolean; onClose: () => void; lastBase: number | null }) {
  const navigate = useNavigate()
  const refresh = useRefresh()
  const [period, setPeriod] = useState(() => today().slice(0, 7))
  const [base, setBase] = useState(lastBase)
  const [risk, setRisk] = useState(1)
  const [tried, setTried] = useState(false)
  const save = useMutation({
    mutationFn: async () => {
      const run = await api<Run>('/api/payroll', { method: 'POST', body: { payrollPeriod: period } })
      try {
        await api(`/api/payroll/${run.id}/calculate`, { method: 'POST', body: { baseSalary: base, jkkRiskClass: risk } })
      } catch (e) {
        // The month exists now: its page shows the calculate step again.
        toast.error(e instanceof Error ? e.message : 'Numa could not calculate.')
      }
      return run
    },
    onSuccess: async (run) => {
      await refresh()
      void navigate(`/team/payroll/${run.id}`)
    },
  })
  return (
    <FormSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Run payroll"
      submitLabel="Calculate"
      onSubmit={() => {
        setTried(true)
        if (period && base) save.mutate()
      }}
      busy={save.isPending}
      error={save.error?.message}
    >
      <Field label="Month" error={tried && !period ? 'Choose a month.' : undefined}>
        {(id) => <Input id={id} type="month" value={period} onChange={(e) => setPeriod(e.target.value)} />}
      </Field>
      <PayInputs base={base} onBase={setBase} risk={risk} onRisk={setRisk} error={tried && !base ? 'Enter the salary.' : undefined} />
    </FormSheet>
  )
}

function ScheduleSheet({ open, onClose, schedule, lastBase }: { open: boolean; onClose: () => void; schedule: Schedule | null; lastBase: number | null }) {
  const refresh = useRefresh()
  const [day, setDay] = useState(String(schedule?.dayOfMonth ?? 25))
  const [base, setBase] = useState(schedule?.baseSalary ?? lastBase)
  const [risk, setRisk] = useState(schedule?.jkkRiskClass ?? 1)
  const [calculate, setCalculate] = useState(schedule?.autoCalculate ?? true)
  const [approve, setApprove] = useState(schedule?.autoApprove ?? false)
  const [tried, setTried] = useState(false)
  const [removing, setRemoving] = useState(false)
  const valid = /^([1-9]|1\d|2[0-8])$/.test(day)
  const save = useMutation({
    mutationFn: () =>
      api('/api/payroll/schedule', {
        method: 'POST',
        body: { dayOfMonth: Number(day), baseSalary: base, jkkRiskClass: risk, autoCalculate: calculate, autoApprove: calculate && approve, active: true },
      }),
    onSuccess: async () => {
      await refresh()
      toast.success('Schedule saved')
      onClose()
    },
  })
  const check = (label: string, value: boolean, set: (v: boolean) => void, disabled?: boolean) => (
    <label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" checked={value && !disabled} disabled={disabled} onChange={(e) => set(e.target.checked)} className="size-5 accent-primary" />
      {label}
    </label>
  )
  return (
    <>
      <FormSheet
        open={open}
        onOpenChange={(o) => !o && onClose()}
        title="Monthly schedule"
        onSubmit={() => {
          setTried(true)
          if (valid && base) save.mutate()
        }}
        busy={save.isPending}
        error={save.error?.message}
      >
        <p className="text-muted">Numa starts the payroll of each month for you. You still save it to the books yourself.</p>
        <Field label="Day of the month" error={tried && !valid ? 'Enter a day from 1 to 28.' : undefined}>
          {(id) => (
            <select id={id} value={day} onChange={(e) => setDay(e.target.value)} className={fieldStyles}>
              {Array.from({ length: 28 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
          )}
        </Field>
        <PayInputs base={base} onBase={setBase} risk={risk} onRisk={setRisk} error={tried && !base ? 'Enter the salary.' : undefined} />
        <div>
          {check('Calculate it', calculate, setCalculate)}
          {check('Approve it too', approve, setApprove, !calculate)}
        </div>
        {schedule && (
          <Button variant="link" className="self-start px-0 text-bad" onClick={() => setRemoving(true)}>
            Stop the schedule
          </Button>
        )}
      </FormSheet>
      <ConfirmDialog
        open={removing}
        onOpenChange={setRemoving}
        destructive
        title="Stop the schedule?"
        description="Numa does not start new payroll runs by itself. Runs that exist stay."
        confirmLabel="Stop"
        onConfirm={async () => {
          await api('/api/payroll/schedule', { method: 'DELETE' })
          await refresh()
          onClose()
        }}
      />
    </>
  )
}

export default function Payroll() {
  const { can } = useSession()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const templateMissing = useTemplateMissing()
  const runs = useQuery({
    queryKey: ['payroll-runs'],
    queryFn: () => api<{ content: Run[] }>('/api/payroll?size=200&sort=payrollPeriod,desc'),
  })
  const people = useQuery({ queryKey: ['people', 'active'], queryFn: () => api<unknown[]>('/api/employees'), enabled: can('EMPLOYEE_VIEW') })
  const schedule = useQuery({
    queryKey: ['payroll-schedule'],
    queryFn: () =>
      api<Schedule>('/api/payroll/schedule').catch((e: unknown) => {
        if (e instanceof ApiError && e.status === 404) return null
        throw e
      }),
  })
  const rows = runs.data?.content ?? []
  const lastRun = rows.find((r) => r.status !== 'CANCELLED' && r.employeeCount > 0)
  const last = useQuery({
    queryKey: ['payroll-run', lastRun?.id],
    queryFn: () => api<{ details: { baseSalary: number }[] }>(`/api/payroll/${lastRun!.id}`),
    enabled: !!lastRun,
  })
  const lastBase = schedule.data?.baseSalary ?? last.data?.details[0]?.baseSalary ?? null
  const nobody = people.data?.length === 0

  const formOpen = params.get('new') === 'payroll' && can('PAYROLL_CREATE')
  const formKey = useOpenKey(formOpen)
  const [planning, setPlanning] = useState(false)
  const planKey = useOpenKey(planning)
  const canPlan = can('PAYROLL_CREATE') && can('PAYROLL_APPROVE')

  const columns: Column<Run>[] = [
    { key: 'month', header: 'Month', slot: 'title', cell: (r) => <span className="font-medium">{monthName(r.payrollPeriod)}</span> },
    { key: 'people', header: 'People', slot: 'subtitle', cell: (r) => <span className="num text-muted">{r.employeeCount} {r.employeeCount === 1 ? 'person' : 'people'}</span> },
    {
      key: 'status',
      header: 'Status',
      slot: 'meta',
      cell: (r) => <StatusDot tone={RUN_STATUS[r.status][1]}>{RUN_STATUS[r.status][0]}</StatusDot>,
    },
    { key: 'net', header: 'Take-home total', slot: 'value', align: 'right', cell: (r) => <Money value={r.totalNetPay} /> },
  ]

  const addButton = can('PAYROLL_CREATE') && !nobody && (
    <Button onClick={() => setParams({ new: 'payroll' }, { replace: true })}>
      <Plus size={16} weight="bold" /> Run payroll
    </Button>
  )

  return (
    <>
      <PageHeader title="Team" tabs={TEAM_TABS} actions={addButton} />
      {templateMissing && <TemplateWarning />}
      {canPlan && schedule.data !== undefined && !nobody && (
        <button type="button" onClick={() => setPlanning(true)} className="press-row mb-3 flex min-h-11 w-full items-center gap-2 rounded-md px-1 text-left">
          <CalendarCheck size={20} className="shrink-0 text-muted" />
          <span className="min-w-0 flex-1">
            {schedule.data
              ? `Numa starts payroll on day ${schedule.data.dayOfMonth} of each month, ${formatRp(schedule.data.baseSalary)} per person.`
              : 'Start payroll automatically each month'}
          </span>
          <span className="font-semibold text-primary">{schedule.data ? 'Change' : 'Set up'}</span>
        </button>
      )}
      <DataList
        label="Payroll"
        columns={columns}
        rows={rows}
        loading={runs.isPending}
        error={runs.error?.message}
        onRetry={() => void runs.refetch()}
        rowKey={(r) => r.id}
        onRowClick={(r) => void navigate(`/team/payroll/${r.id}`)}
        empty={
          nobody ? (
            <EmptyState
              icon={Wallet}
              title="Add your people first"
              body="Payroll pays the active people in Team. Add them, then run the month here."
              action={<Button onClick={() => void navigate('/team?new=person')}>New person</Button>}
            />
          ) : (
            <EmptyState icon={Wallet} title="No payroll yet" body="Run the month to get take-home pay, BPJS and PPh 21 for each person." action={addButton} />
          )
        }
      />
      {formKey > 0 && (
        <NewRun key={`${formKey}-${lastBase ?? ''}`} open={formOpen} onClose={() => setParams({}, { replace: true })} lastBase={lastBase} />
      )}
      {planKey > 0 && <ScheduleSheet key={planKey} open={planning} onClose={() => setPlanning(false)} schedule={schedule.data ?? null} lastBase={lastBase} />}
    </>
  )
}
