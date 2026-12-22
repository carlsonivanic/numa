import { useMutation, useQuery } from '@tanstack/react-query'
import { PencilSimple } from '@phosphor-icons/react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import {
  ConfirmDialog, ErrorState, Group, KeyValue, ListRow, Money, PageHeader, Section, SkeletonChart, StatusDot, useDetailParam,
} from '@/components/kit'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { formatDate, formatRp } from '@/lib/format'
import { useSession } from '@/lib/session'
import { today, useOpenKey, useRefresh } from '../shared/data'
import { docParam, DocPanel } from '../shared/doc-detail'
import { billedAndPaid, type Milestone, PROJECT_STATUS, type ProjectDetail, type Term, TRIGGER, useSalesRows } from './data'
import { ProjectForm } from './form'
import { MilestoneForm, TermForm } from './parts'

const STEP_STATUS = { PENDING: ['Not started', 'neutral'], IN_PROGRESS: ['Busy', 'primary'], COMPLETED: ['Done', 'good'] } as const
const INVOICE_STATUS = {
  DRAFT: ['Draft', 'neutral'],
  SENT: ['Sent', 'primary'],
  PARTIAL: ['Partly paid', 'warn'],
  PAID: ['Paid', 'good'],
  OVERDUE: ['Overdue', 'bad'],
  CANCELLED: ['Cancelled', 'neutral'],
} as const

interface Profit {
  totalIncome: number
  totalExpense: number
  profit: number
  marginPercent: number
}

export default function ProjectPage() {
  const { id = '' } = useParams()
  const { can } = useSession()
  const refresh = useRefresh()
  const navigate = useNavigate()
  const doc = useDetailParam('doc')
  const query = useQuery({ queryKey: ['project', id], queryFn: () => api<ProjectDetail>(`/api/numa/projects/${id}`) })
  const sales = useSalesRows()
  const profit = useQuery({
    queryKey: ['project-profit', id],
    queryFn: () => api<Profit>(`/api/numa/projects/${id}/profitability?from=2000-01-01&to=${today()}`),
    enabled: can('REPORT_VIEW'),
  })
  const [editing, setEditing] = useState(false)
  const [step, setStep] = useState<Milestone | 'new' | null>(null)
  const [term, setTerm] = useState<Term | 'new' | null>(null)
  const [asking, setAsking] = useState<'archive' | 'complete' | { milestone: Milestone } | null>(null)
  const editKey = useOpenKey(editing)
  const stepKey = useOpenKey(step !== null)
  const termKey = useOpenKey(term !== null)
  const edit = can('PROJECT_EDIT')

  const act = useMutation({
    mutationFn: (path: string) => api(`/api/numa/projects/${id}/${path}`, { method: 'POST' }),
    onSuccess: () => refresh(),
    onError: (e) => toast.error(e.message),
  })
  const invoice = useMutation({
    mutationFn: (termId: string) => api<{ invoiceId: string }>(`/api/numa/projects/${id}/payment-terms/${termId}/invoice`, { method: 'POST' }),
    onSuccess: async ({ invoiceId }) => {
      await refresh()
      toast.success('Draft invoice made. Add its lines, then send it.', { duration: 8000 })
      void navigate(`/sales/invoice/${invoiceId}`)
    },
    onError: (e) => toast.error(e.message),
  })

  if (query.isError) {
    return (
      <>
        <PageHeader title="Project" back="/sales/projects" />
        <Group>
          <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        </Group>
      </>
    )
  }
  const d = query.data
  if (!d) {
    return (
      <>
        <PageHeader title="Project" back="/sales/projects" />
        <Group>
          <SkeletonChart height={120} />
        </Group>
      </>
    )
  }
  const p = d.project
  const money = sales.data ? billedAndPaid(d.invoices, sales.data) : undefined

  return (
    <>
      <PageHeader
        title={p.name}
        back="/sales/projects"
        actions={
          edit && (
            <>
              <Button variant="secondary" onClick={() => setEditing(true)}>
                <PencilSimple size={16} /> Edit
              </Button>
              {p.status === 'ACTIVE' ? (
                <Button onClick={() => setAsking('complete')}>Mark as done</Button>
              ) : (
                <Button variant="secondary" disabled={act.isPending} onClick={() => act.mutate('reactivate')}>
                  Reopen
                </Button>
              )}
            </>
          )
        }
      />
      <p className="mb-3 flex flex-wrap items-center gap-x-3 px-1 text-muted">
        <StatusDot tone={PROJECT_STATUS[p.status][1]}>{PROJECT_STATUS[p.status][0]}</StatusDot>
        {p.clientName ?? 'No customer'}
      </p>

      <div className="grid grid-cols-1 items-start gap-x-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          <Group className="mb-6 p-4 md:p-5">
            <p className="text-caption font-medium text-muted">Price agreed</p>
            {p.contractValue == null ? <p className="text-section">Not set</p> : <Money value={p.contractValue} size="hero" className="block" />}
            <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2">
              {[
                ['Billed', money && formatRp(money.billed)],
                ['Paid', money && formatRp(money.paid)],
                ['Progress', `${p.progress}%`],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-caption text-muted">{label}</dt>
                  <dd className="num text-section">{value ?? '…'}</dd>
                </div>
              ))}
            </dl>
            <div role="progressbar" aria-label="Progress" aria-valuenow={p.progress} aria-valuemin={0} aria-valuemax={100} className="mt-3 h-1.5 rounded-full bg-subtle">
              <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, p.progress)}%` }} />
            </div>
          </Group>

          <Section
            title="Payments from the customer"
            action={
              edit && (
                <Button variant="link" size="sm" className="px-0" onClick={() => setTerm('new')}>
                  Add payment
                </Button>
              )
            }
          >
            <Group className="px-4">
              {d.paymentTerms.length === 0 ? (
                <p className="py-3 text-muted">Say when the customer pays, for example 30% when you sign.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {d.paymentTerms.map((t) => (
                    <li key={t.id} className="py-3">
                      <div className="flex justify-between gap-3">
                        <span className="min-w-0">
                          <span className="block font-medium">{t.name}</span>
                          <span className="block text-caption text-muted">
                            {t.dueTrigger === 'FIXED_DATE' && t.dueDate
                              ? formatDate(t.dueDate)
                              : t.dueTrigger === 'ON_MILESTONE'
                                ? `When “${d.milestones.find((m) => m.id === t.milestoneId)?.name ?? 'a step'}” is done`
                                : TRIGGER[t.dueTrigger]}
                            {t.percentage != null && `, ${t.percentage}%`}
                          </span>
                        </span>
                        <Money value={t.calculatedAmount} />
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-4">
                        {t.invoices.map((i) => (
                          <Button key={i.id} variant="link" size="sm" className="px-0" onClick={() => doc.open(docParam('invoice', i.id))}>
                            {i.number} ({INVOICE_STATUS[i.status][0].toLowerCase()})
                          </Button>
                        ))}
                        {can('INVOICE_CREATE') && t.invoices.every((i) => i.status === 'CANCELLED') && (
                          <Button size="sm" variant="soft" disabled={invoice.isPending || !p.clientId} onClick={() => invoice.mutate(t.id)}>
                            Make invoice
                          </Button>
                        )}
                        {edit && (
                          <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setTerm(t)} aria-label={`Edit ${t.name}`}>
                            Edit
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {!p.clientId && d.paymentTerms.length > 0 && <p className="pb-3 text-caption text-warn">Add a customer to the project to make invoices.</p>}
            </Group>
          </Section>

          <Section
            title="Steps"
            action={
              edit && (
                <Button variant="link" size="sm" className="px-0" onClick={() => setStep('new')}>
                  Add step
                </Button>
              )
            }
          >
            <Group className="px-4">
              {d.milestones.length === 0 ? (
                <p className="py-3 text-muted">Split the work into steps to see the progress.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {d.milestones.map((m) => (
                    <li key={m.id} className="py-3">
                      <div className="flex justify-between gap-3">
                        <span className="min-w-0">
                          <span className="block font-medium">{m.name}</span>
                          <span className="block text-caption text-muted">
                            {[
                              `${m.weightPercent}%`,
                              m.actualDate ? `done ${formatDate(m.actualDate)}` : m.targetDate ? `planned ${formatDate(m.targetDate)}` : '',
                            ]
                              .filter(Boolean)
                              .join(', ')}
                          </span>
                        </span>
                        <StatusDot tone={STEP_STATUS[m.status][1]} className="self-start">
                          {STEP_STATUS[m.status][0]}
                        </StatusDot>
                      </div>
                      {edit && (
                        <div className="mt-1 flex flex-wrap items-center gap-x-2">
                          {m.status === 'PENDING' && (
                            <Button size="sm" variant="soft" disabled={act.isPending} onClick={() => act.mutate(`milestones/${m.id}/start`)}>
                              Start
                            </Button>
                          )}
                          {m.status !== 'COMPLETED' && (
                            <Button size="sm" variant="soft" onClick={() => setAsking({ milestone: m })}>
                              Mark as done
                            </Button>
                          )}
                          {m.status === 'COMPLETED' && (
                            <Button size="sm" variant="ghost" disabled={act.isPending} onClick={() => act.mutate(`milestones/${m.id}/reset`)}>
                              Not done after all
                            </Button>
                          )}
                          <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setStep(m)} aria-label={`Edit ${m.name}`}>
                            Edit
                          </Button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Group>
          </Section>

          {d.invoices.length > 0 && (
            <Section title="Invoices">
              <Group>
                {d.invoices.map((i) => (
                  <ListRow
                    key={i.id}
                    title={i.number}
                    subtitle={formatDate(i.date)}
                    value={<Money value={i.total} />}
                    meta={<StatusDot tone={INVOICE_STATUS[i.status][1]}>{INVOICE_STATUS[i.status][0]}</StatusDot>}
                    onClick={() => doc.open(docParam('invoice', i.id))}
                  />
                ))}
              </Group>
            </Section>
          )}
        </div>

        <div>
          {can('REPORT_VIEW') && (
            <Section title="Profit">
              <Group className="px-4 py-1">
                {profit.isError ? (
                  <p className="py-3 text-bad">{profit.error.message}</p>
                ) : !profit.data ? (
                  <div className="skeleton my-3 h-20" />
                ) : (
                  <>
                    <KeyValue
                      items={[
                        { label: 'Income', value: formatRp(profit.data.totalIncome) },
                        { label: 'Cost', value: formatRp(profit.data.totalExpense) },
                        { label: 'Profit', value: <strong>{formatRp(profit.data.profit)}</strong> },
                        ...(p.budgetAmount != null ? [{ label: 'Cost budget', value: formatRp(p.budgetAmount) }] : []),
                      ]}
                    />
                    <p className="pb-3 text-caption text-muted">Only book entries that name this project count.</p>
                  </>
                )}
              </Group>
            </Section>
          )}
          <Section title="Details">
            <Group className="px-4 py-1">
              <KeyValue
                items={[
                  { label: 'Start', value: p.startDate ? formatDate(p.startDate) : 'Not set' },
                  { label: 'End', value: p.endDate ? formatDate(p.endDate) : 'Not set' },
                  { label: 'Code', value: p.code },
                ]}
              />
              {d.description && <p className="border-t border-line py-2.5 whitespace-pre-line">{d.description}</p>}
            </Group>
            {edit && p.status !== 'ARCHIVED' && (
              <Button variant="link" className="mt-1 text-bad" onClick={() => setAsking('archive')}>
                Archive project
              </Button>
            )}
          </Section>
        </div>
      </div>

      <DocPanel />
      {editKey > 0 && <ProjectForm key={`e${editKey}`} open={editing} onClose={() => setEditing(false)} detail={d} onSaved={() => setEditing(false)} />}
      {stepKey > 0 && step !== null && (
        <MilestoneForm key={`s${stepKey}`} open onClose={() => setStep(null)} projectId={id} milestone={step === 'new' ? undefined : step} />
      )}
      {termKey > 0 && term !== null && <TermForm key={`t${termKey}`} open onClose={() => setTerm(null)} detail={d} term={term === 'new' ? undefined : term} />}
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(o) => !o && setAsking(null)}
        title={asking === 'archive' ? 'Archive this project?' : asking === 'complete' ? 'Mark the project as done?' : 'Mark this step as done?'}
        description={
          asking === 'archive'
            ? 'It leaves the list. Its invoices and history stay. You can reopen it.'
            : asking === 'complete'
              ? 'You can reopen it later.'
              : 'Numa can record the income of this step in the books.'
        }
        confirmLabel={asking === 'archive' ? 'Archive' : 'Mark as done'}
        onConfirm={async () => {
          const path = typeof asking === 'object' ? `milestones/${asking!.milestone.id}/complete` : asking!
          await api(`/api/numa/projects/${id}/${path}`, { method: 'POST' })
          await refresh()
        }}
      />
    </>
  )
}
