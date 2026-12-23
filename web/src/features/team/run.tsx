import { useMutation, useQuery } from '@tanstack/react-query'
import { Trash } from '@phosphor-icons/react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import {
  type Column, ConfirmDialog, DataList, DateField, DetailPanel, ErrorState, Field, FormSheet, Group, KeyValue, Money, MoneyInput,
  PageHeader, Section, SkeletonChart, StatusDot, Stepper, useDetailParam,
} from '@/components/kit'
import { Button } from '@/components/ui/button'
import { fieldStyles, Input } from '@/components/ui/input'
import { today, useAccounts, usable, useOpenKey, useRefresh } from '@/features/sales/shared/data'
import { api, ApiError } from '@/lib/api'
import { formatDate, formatRp } from '@/lib/format'
import { useSession } from '@/lib/session'
import { useIsMobile } from '@/lib/utils'
import { monthName, type PayLine, type RunDetail, RUN_STATUS, useTemplateMissing } from './pay-data'
import { PayInputs, TemplateWarning } from './pay-parts'

const STEPS = ['Prepare', 'Check', 'Approve', 'Books', 'Paid']
const LIABILITY = { NET_PAY: 'Take-home pay', BPJS: 'BPJS', PPH21: 'PPh 21 tax' }
type Liability = keyof typeof LIABILITY

interface Payments {
  liabilities: { liability: Liability; accrued: number; paid: number; pending: number; outstanding: number }[]
  payments: { id: string; liability: Liability; paymentDate: string; amount: number; transactionStatus: string }[]
}

function PaySheet({ open, onClose, runId, owed }: { open: boolean; onClose: () => void; runId: string; owed: Payments['liabilities'] }) {
  const refresh = useRefresh()
  const accounts = useAccounts()
  const cash = usable(accounts.data ?? []).filter((a) => a.isCashBank)
  const [liability, setLiability] = useState<Liability>(owed[0].liability)
  const [typed, setTyped] = useState<number | null>(null)
  const [account, setAccount] = useState('')
  const [date, setDate] = useState(today)
  const [tried, setTried] = useState(false)
  const open_ = owed.find((o) => o.liability === liability)!.outstanding
  const amount = typed ?? open_
  const from = account || cash[0]?.code || ''
  const save = useMutation({
    mutationFn: () =>
      api(`/api/payroll/${runId}/payments`, {
        method: 'POST',
        body: { liability, paymentDate: date, bankAccountCode: from, amount, feeAmount: 0, autoPost: true },
      }),
    onSuccess: async () => {
      await refresh()
      toast.success('Payment recorded')
      onClose()
    },
  })
  const error = !amount ? 'Enter the amount.' : amount > open_ ? `The most you can record is ${formatRp(open_)}.` : undefined
  return (
    <FormSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Record payment"
      amounts
      submitLabel="Record payment"
      onSubmit={() => {
        setTried(true)
        if (!error && from && date) save.mutate()
      }}
      busy={save.isPending}
      error={save.error?.message}
    >
      <Field label="What you paid">
        {(id) => (
          <select
            id={id}
            value={liability}
            onChange={(e) => {
              setLiability(e.target.value as Liability)
              setTyped(null)
            }}
            className={fieldStyles}
          >
            {owed.map((o) => (
              <option key={o.liability} value={o.liability}>
                {LIABILITY[o.liability]}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label="Amount" error={tried ? error : undefined} hint={`Open: ${formatRp(open_)}`}>
        {(id) => <MoneyInput id={id} big value={amount} onChange={(v) => setTyped(v ?? 0)} />}
      </Field>
      <Field label="Paid from">
        {(id) => (
          <select id={id} value={from} onChange={(e) => setAccount(e.target.value)} className={fieldStyles}>
            {cash.map((a) => (
              <option key={a.id} value={a.code}>
                {a.name}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label="Date">{(id) => <DateField id={id} value={date} onChange={setDate} max={today()} />}</Field>
    </FormSheet>
  )
}

function ExtraSheet({ open, onClose, runId }: { open: boolean; onClose: () => void; runId: string }) {
  const refresh = useRefresh()
  const people = useQuery({ queryKey: ['people', 'active'], queryFn: () => api<{ id: string; name: string }[]>('/api/employees') })
  const [who, setWho] = useState('')
  const [type, setType] = useState('BONUS')
  const [amount, setAmount] = useState<number | null>(null)
  const [description, setDescription] = useState('')
  const [tried, setTried] = useState(false)
  const save = useMutation({
    mutationFn: () =>
      api(`/api/payroll/${runId}/additions`, { method: 'POST', body: { employeeId: who, type, amount, description: description.trim() || null } }),
    onSuccess: async () => {
      await refresh()
      toast.success('Row added')
      onClose()
    },
  })
  return (
    <FormSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Add bonus or THR"
      submitLabel="Add"
      onSubmit={() => {
        setTried(true)
        if (who && amount) save.mutate()
      }}
      busy={save.isPending}
      error={save.error?.message}
    >
      <Field label="Person" error={tried && !who ? 'Choose a person.' : undefined}>
        {(id) => (
          <select id={id} value={who} onChange={(e) => setWho(e.target.value)} className={fieldStyles}>
            <option value="">Choose</option>
            {people.data?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label="Kind">
        {(id) => (
          <select id={id} value={type} onChange={(e) => setType(e.target.value)} className={fieldStyles}>
            <option value="BONUS">Bonus</option>
            <option value="THR">THR (holiday pay)</option>
          </select>
        )}
      </Field>
      <Field label="Amount" error={tried && !amount ? 'Enter the amount.' : undefined}>
        {(id) => <MoneyInput id={id} value={amount} onChange={setAmount} />}
      </Field>
      <Field label="Note">{(id) => <Input id={id} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={255} />}</Field>
    </FormSheet>
  )
}

function Calculate({ run }: { run: RunDetail }) {
  const refresh = useRefresh()
  const [base, setBase] = useState<number | null>(run.details[0]?.baseSalary ?? null)
  const [risk, setRisk] = useState(run.details[0]?.jkkRiskClass ?? 1)
  const [tried, setTried] = useState(false)
  const save = useMutation({
    mutationFn: () => api(`/api/payroll/${run.id}/calculate`, { method: 'POST', body: { baseSalary: base, jkkRiskClass: risk } }),
    onSuccess: async () => {
      await refresh()
      toast.success('Calculated')
    },
  })
  return (
    <Group className="mb-4 flex flex-col gap-4 p-4">
      <PayInputs base={base} onBase={setBase} risk={risk} onRisk={setRisk} error={tried && !base ? 'Enter the salary.' : undefined} />
      {save.error && (
        <p role="alert" className="text-caption text-bad">
          {save.error.message}
        </p>
      )}
      <Button
        size="lg"
        className="md:self-start"
        disabled={save.isPending}
        onClick={() => {
          setTried(true)
          if (base) save.mutate()
        }}
      >
        {save.isPending ? 'Calculating…' : 'Calculate'}
      </Button>
    </Group>
  )
}

function PersonPay({ line, run }: { line: PayLine; run: RunDetail }) {
  const { can } = useSession()
  const rows = (list: [string, number][]) => list.filter(([, v]) => v !== 0).map(([label, v]) => ({ label, value: formatRp(v) }))
  return (
    <>
      <p className="font-medium">{line.employeeName}</p>
      <p className="text-caption text-muted">Take-home</p>
      <Money value={line.netPay} size="stat" />
      <h3 className="mt-4 text-section">Earned</h3>
      <KeyValue items={rows([['Base salary', line.baseSalary], ['Bonus', line.bonus], ['THR', line.thr], ['Gross', line.grossSalary]])} />
      <h3 className="mt-4 text-section">Taken off</h3>
      <KeyValue
        items={rows([
          ['BPJS health', line.bpjsKesEmployee],
          ['BPJS old age (JHT)', line.bpjsJhtEmployee],
          ['BPJS pension (JP)', line.bpjsJpEmployee],
          ['PPh 21 tax', line.pph21],
        ])}
      />
      <h3 className="mt-4 text-section">Paid by the company on top</h3>
      <KeyValue
        items={rows([
          ['BPJS health', line.bpjsKesCompany],
          ['BPJS accident (JKK)', line.bpjsJkk],
          ['BPJS death (JKM)', line.bpjsJkm],
          ['BPJS old age (JHT)', line.bpjsJhtCompany],
          ['BPJS pension (JP)', line.bpjsJpCompany],
        ])}
      />
      {can('PAYROLL_EXPORT') && (
        <Button asChild variant="secondary" className="mt-4 w-full">
          <a href={`/api/payroll/${run.id}/payslip/${line.employeeId}/pdf`}>Payslip PDF</a>
        </Button>
      )}
    </>
  )
}

export default function RunPage() {
  const { id = '' } = useParams()
  const { can } = useSession()
  const navigate = useNavigate()
  const refresh = useRefresh()
  const mobile = useIsMobile()
  const person = useDetailParam('person')
  const templateMissing = useTemplateMissing()
  const query = useQuery({ queryKey: ['payroll-run', id], queryFn: () => api<RunDetail>(`/api/payroll/${id}`) })
  const run = query.data
  const posted = run?.status === 'POSTED'
  const payments = useQuery({ queryKey: ['payroll-payments', id], queryFn: () => api<Payments>(`/api/payroll/${id}/payments`), enabled: posted })
  const [adding, setAdding] = useState(false)
  const [paying, setPaying] = useState(false)
  const [asking, setAsking] = useState<'approve' | 'post' | 'cancel' | 'delete' | { payment: string } | null>(null)
  const [outside, setOutside] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const addKey = useOpenKey(adding)
  const payKey = useOpenKey(paying)

  if (query.isError) {
    return (
      <>
        <PageHeader title="Payroll" back="/team/payroll" />
        <Group>
          <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        </Group>
      </>
    )
  }
  if (!run) {
    return (
      <>
        <PageHeader title="Payroll" back="/team/payroll" />
        <Group>
          <SkeletonChart height={160} />
        </Group>
      </>
    )
  }

  // The server writes these in Indonesian. The two we know get plain words.
  const warnings = [
    ...new Set(
      run.warnings
        .filter((w) => !(templateMissing && w.includes('template payroll')))
        .map((w) =>
          w.includes('mendebit akun gaji')
            ? `Entry ${w.match(/TRX-[\d-]+/)?.[0] ?? ''} outside payroll also records salary for this month.`
            : w,
        ),
    ),
  ]
  const owed = payments.data?.liabilities.filter((l) => l.outstanding > 0) ?? []
  const paid = !!payments.data && owed.length === 0
  const current = { DRAFT: 0, CALCULATED: 1, APPROVED: 3, POSTED: paid ? 5 : 4, CANCELLED: 0 }[run.status]
  const [word, tone] = RUN_STATUS[run.status]
  const editable = run.status === 'DRAFT' || run.status === 'CALCULATED'
  const net = run.details.reduce((s, d) => s + d.netPay, 0)

  const post = async (confirmed: boolean) => {
    try {
      await api(`/api/payroll/${id}/post${confirmed ? '?confirmSalaryBookedOutside=true' : ''}`, { method: 'POST' })
    } catch (e) {
      // Salary already booked by hand: the server asks for a second yes.
      if (!confirmed && e instanceof ApiError && e.message.includes('di luar payroll')) return setOutside(e.message)
      throw e
    }
    await refresh()
    toast.success('Saved to books')
  }

  const next =
    run.status === 'CALCULATED' && can('PAYROLL_APPROVE') ? (
      <Button size="lg" onClick={() => setAsking('approve')}>
        Approve
      </Button>
    ) : run.status === 'APPROVED' && can('PAYROLL_POST') ? (
      <Button size="lg" disabled={templateMissing} onClick={() => setAsking('post')}>
        Save to books
      </Button>
    ) : posted && owed.length > 0 && can('PAYROLL_POST') ? (
      <Button size="lg" onClick={() => setPaying(true)}>
        Record payment
      </Button>
    ) : null

  const columns: Column<PayLine>[] = [
    { key: 'name', header: 'Name', slot: 'title', cell: (d) => <span className="font-medium" title={d.employeeName}>{d.employeeName}</span> },
    { key: 'gross', header: 'Gross', slot: 'subtitle', align: 'right', cell: (d) => <span className="num">{mobile && <span className="text-muted">Gross </span>}{formatRp(d.grossSalary)}</span> },
    { key: 'bpjs', header: 'BPJS', align: 'right', cell: (d) => <Money value={d.totalDeductions - d.pph21} />, className: '[html[data-panel]_&]:max-2xl:hidden' },
    { key: 'tax', header: 'PPh 21', slot: 'meta', align: 'right', cell: (d) => <span className="num">{mobile && 'Tax '}{formatRp(d.pph21)}</span>, className: '[html[data-panel]_&]:max-2xl:hidden' },
    { key: 'net', header: 'Take-home', slot: 'value', align: 'right', cell: (d) => <Money value={d.netPay} className="font-semibold" /> },
  ]

  return (
    <>
      <PageHeader title={monthName(run.payrollPeriod)} back="/team/payroll" />
      {templateMissing && run.status !== 'POSTED' && run.status !== 'CANCELLED' && <TemplateWarning />}
      {warnings.length > 0 && run.status !== 'CANCELLED' && (
        <ul className="mb-4 rounded-lg bg-warn-soft px-4 py-3">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      <Group className="mb-4 p-4 md:p-5">
        {run.status !== 'CANCELLED' && <Stepper steps={STEPS} current={current} className="mb-4" />}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <StatusDot tone={paid ? 'good' : tone}>{paid ? 'Paid' : word}</StatusDot>
            {run.details.length > 0 && (
              <>
                <Money value={net} size="hero" className="block" />
                <p className="text-caption text-muted">
                  Take-home for {run.employeeCount} {run.employeeCount === 1 ? 'person' : 'people'}. Gross {formatRp(run.totalGross)}, PPh 21{' '}
                  {formatRp(run.totalPph21)}.
                </p>
              </>
            )}
          </div>
          {next && <div className="max-md:w-full [&>*]:max-md:w-full">{next}</div>}
        </div>
      </Group>

      {run.status === 'DRAFT' && can('PAYROLL_CREATE') && <Calculate run={run} />}

      {run.details.length > 0 && (
        <Section title="People">
          <DataList
            label="People in this payroll"
            columns={columns}
            rows={run.details}
            rowKey={(d) => d.employeeId}
            selectedKey={person.id}
            onRowClick={(d) => person.open(d.employeeId)}
            empty={null}
          />
        </Section>
      )}

      {(run.additions.length > 0 || (editable && can('PAYROLL_CREATE'))) && (
        <Section
          title="Bonus and THR"
          action={
            editable &&
            can('PAYROLL_CREATE') && (
              <Button variant="link" size="sm" className="px-0" onClick={() => setAdding(true)}>
                Add row
              </Button>
            )
          }
        >
          <Group className="px-4">
            {run.additions.length === 0 ? (
              <p className="py-3 text-muted">No extra rows.</p>
            ) : (
              <ul className="divide-y divide-line">
                {run.additions.map((a) => (
                  <li key={a.id} className="flex min-h-12 items-center gap-3 py-1.5">
                    <span className="min-w-0 flex-1">
                      {a.employeeName}
                      <span className="block truncate text-caption text-muted">
                        {[a.type === 'THR' ? 'THR' : 'Bonus', a.description].filter(Boolean).join(', ')}
                      </span>
                    </span>
                    <Money value={a.amount} />
                    {editable && can('PAYROLL_CREATE') && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove the row of ${a.employeeName}`}
                        onClick={async () => {
                          try {
                            await api(`/api/payroll/${id}/additions/${a.id}`, { method: 'DELETE' })
                            await refresh()
                          } catch (e) {
                            toast.error(e instanceof Error ? e.message : 'The request did not work.')
                          }
                        }}
                      >
                        <Trash size={18} />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Group>
        </Section>
      )}

      {posted && (
        <Section title="Payments">
          <Group className="px-4 py-1">
            {payments.isError && <p className="py-3 text-bad">{payments.error.message}</p>}
            {payments.isPending && <div className="skeleton my-3 h-10" />}
            {payments.data && (
              <>
                <KeyValue
                  items={payments.data.liabilities
                    .filter((l) => l.accrued !== 0)
                    .map((l) => ({
                      label: LIABILITY[l.liability],
                      value: l.outstanding > 0 ? `${formatRp(l.outstanding)} open of ${formatRp(l.accrued)}` : `${formatRp(l.accrued)} paid`,
                    }))}
                />
                {payments.data.payments.length > 0 && (
                  <ul className="divide-y divide-line border-t border-line">
                    {payments.data.payments.map((p) => (
                      <li key={p.id} className="flex min-h-12 items-center gap-3 py-1.5">
                        <span className="min-w-0 flex-1">
                          {LIABILITY[p.liability]}
                          <span className="block text-caption text-muted">
                            {formatDate(p.paymentDate)}
                            {p.transactionStatus === 'DRAFT' && ', draft'}
                          </span>
                        </span>
                        <Money value={p.amount} />
                        {p.transactionStatus === 'DRAFT' && can('PAYROLL_POST') && (
                          <Button variant="ghost" size="icon" aria-label="Delete this payment" onClick={() => setAsking({ payment: p.id })}>
                            <Trash size={18} />
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </Group>
        </Section>
      )}

      {run.details.length > 0 && can('PAYROLL_EXPORT') && run.status !== 'CANCELLED' && (
        <Section title="Downloads">
          <Group className="px-4 py-1">
            <ul className="divide-y divide-line">
              {[
                ['summary', 'Payroll summary'],
                ['pph21', 'PPh 21 list'],
                ['bpjs', 'BPJS list'],
              ].map(([report, label]) => (
                <li key={report} className="flex min-h-11 items-center gap-4">
                  <span className="flex-1">{label}</span>
                  <a className="py-2 font-semibold text-primary" href={`/api/payroll/${id}/export/${report}/pdf`}>
                    PDF
                  </a>
                  <a className="py-2 font-semibold text-primary" href={`/api/payroll/${id}/export/${report}/excel`}>
                    Excel
                  </a>
                </li>
              ))}
            </ul>
          </Group>
        </Section>
      )}

      <div className="flex gap-2">
        {run.status === 'DRAFT' && can('PAYROLL_CREATE') && (
          <Button variant="link" className="text-bad" onClick={() => setAsking('delete')}>
            Delete this run
          </Button>
        )}
        {(run.status === 'CALCULATED' || run.status === 'APPROVED') && can('PAYROLL_CANCEL') && (
          <Button
            variant="link"
            className="text-bad"
            onClick={() => {
              setReason('')
              setAsking('cancel')
            }}
          >
            Cancel this run
          </Button>
        )}
      </div>

      <DetailPanel param="person" title="Pay">
        {(employeeId) => {
          const line = run.details.find((d) => d.employeeId === employeeId)
          return line ? <PersonPay line={line} run={run} /> : <p className="text-muted">This person is not in the run.</p>
        }}
      </DetailPanel>
      {addKey > 0 && <ExtraSheet key={`a${addKey}`} open={adding} onClose={() => setAdding(false)} runId={id} />}
      {payKey > 0 && owed.length > 0 && <PaySheet key={`p${payKey}`} open={paying} onClose={() => setPaying(false)} runId={id} owed={owed} />}

      <ConfirmDialog
        open={asking === 'approve'}
        onOpenChange={(o) => !o && setAsking(null)}
        title="Approve this payroll?"
        description={`${run.employeeCount} people, ${formatRp(net)} take-home. After this you cannot change the rows.`}
        confirmLabel="Approve"
        onConfirm={async () => {
          await api(`/api/payroll/${id}/approve`, { method: 'POST' })
          await refresh()
          toast.success('Approved')
        }}
      />
      <ConfirmDialog
        open={asking === 'post'}
        onOpenChange={(o) => !o && setAsking(null)}
        title="Save to the books?"
        description={`Numa records the salary cost and what you owe to people, BPJS and tax for ${monthName(run.payrollPeriod)}. You cannot undo this here.`}
        confirmLabel="Save to books"
        onConfirm={() => post(false)}
      />
      <ConfirmDialog
        open={outside !== null}
        onOpenChange={(o) => !o && setOutside(null)}
        destructive
        title="Salary is already in the books"
        description={`Entries outside payroll already record salary for this month (${[...(outside ?? '').matchAll(/TRX-[\d-]+/g)].map((m) => m[0]).join(', ')}). If you save this run too, the cost counts twice.`}
        confirmLabel="Save anyway"
        onConfirm={() => post(true)}
      />
      <ConfirmDialog
        open={asking === 'delete'}
        onOpenChange={(o) => !o && setAsking(null)}
        destructive
        title="Delete this run?"
        description="The month is removed. You can start it again."
        confirmLabel="Delete"
        onConfirm={async () => {
          await api(`/api/payroll/${id}`, { method: 'DELETE' })
          await navigate('/team/payroll', { replace: true })
          await refresh()
        }}
      />
      <ConfirmDialog
        open={asking === 'cancel'}
        onOpenChange={(o) => !o && setAsking(null)}
        destructive
        title="Cancel this run?"
        description={
          <>
            The run stays in the list as cancelled, and Numa cannot start the same month again.
            <label className="mt-3 block text-caption font-medium">
              Reason
              <Input className="mt-1" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
            </label>
          </>
        }
        confirmLabel="Cancel run"
        cancelLabel="Keep"
        onConfirm={async () => {
          if (!reason.trim()) throw new Error('Enter a reason.')
          await api(`/api/payroll/${id}/cancel`, { method: 'POST', body: { reason: reason.trim() } })
          await refresh()
        }}
      />
      <ConfirmDialog
        open={typeof asking === 'object' && asking !== null}
        onOpenChange={(o) => !o && setAsking(null)}
        destructive
        title="Delete this payment?"
        description="Numa removes the payment and its draft book entry."
        confirmLabel="Delete"
        onConfirm={async () => {
          await api(`/api/payroll/${id}/payments/${(asking as { payment: string }).payment}`, { method: 'DELETE' })
          await refresh()
        }}
      />
    </>
  )
}
