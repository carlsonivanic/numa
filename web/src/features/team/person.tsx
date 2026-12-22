import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog, DateField, ErrorState, Field, FormSheet, KeyValue, Money, MoneyInput, SkeletonRows, StatusDot } from '@/components/kit'
import { Button } from '@/components/ui/button'
import { fieldStyles } from '@/components/ui/input'
import { today, useOpenKey, useRefresh } from '@/features/sales/shared/data'
import { api, postForm } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { useSession } from '@/lib/session'
import { EMPLOYMENT, mask, type Person, ptkpWords, type SalaryPart, STATUS } from './data'
import { PersonForm } from './person-form'

function PartSheet({ open, onClose, personId }: { open: boolean; onClose: () => void; personId: string }) {
  const refresh = useRefresh()
  const components = useQuery({
    queryKey: ['salary-components'],
    queryFn: () => api<{ id: string; name: string; defaultAmount: number | null }[]>('/api/salary-components'),
  })
  const [component, setComponent] = useState('')
  const [amount, setAmount] = useState<number | null>(null)
  const [date, setDate] = useState(today)
  const [tried, setTried] = useState(false)
  const save = useMutation({
    mutationFn: () =>
      api(`/api/employees/${personId}/salary-components`, {
        method: 'POST',
        body: { salaryComponentId: component, amount, effectiveDate: date },
      }),
    onSuccess: async () => {
      await refresh()
      toast.success('Salary part added')
      onClose()
    },
  })
  const none = components.data?.length === 0
  return (
    <FormSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Add salary part"
      submitLabel="Add"
      onSubmit={() => {
        setTried(true)
        if (component && amount !== null && date) save.mutate()
      }}
      busy={save.isPending}
      error={save.error?.message ?? components.error?.message}
    >
      {none && (
        <p className="rounded-md bg-warn-soft px-3 py-2.5">
          There are no kinds of salary part yet. <a className="font-medium text-primary" href="/salary-components">Make one first</a>.
        </p>
      )}
      <Field label="Part" error={tried && !component ? 'Choose a part.' : undefined}>
        {(id) => (
          <select
            id={id}
            value={component}
            onChange={(e) => {
              setComponent(e.target.value)
              setAmount(components.data?.find((c) => c.id === e.target.value)?.defaultAmount ?? amount)
            }}
            className={fieldStyles}
          >
            <option value="">Choose</option>
            {components.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label="Amount each month" error={tried && amount === null ? 'Enter the amount.' : undefined}>
        {(id) => <MoneyInput id={id} value={amount} onChange={setAmount} />}
      </Field>
      <Field label="From">{(id) => <DateField id={id} value={date} onChange={setDate} />}</Field>
    </FormSheet>
  )
}

export function PersonDetail({ id }: { id: string }) {
  const { can } = useSession()
  const refresh = useRefresh()
  const people = useQuery({ queryKey: ['person', id], queryFn: () => api<Person>(`/api/employees/${id}`) })
  // The record does not say if the person is active: the list does.
  const list = useQuery({ queryKey: ['people', 'active'], queryFn: () => api<Person[]>('/api/employees') })
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [asking, setAsking] = useState(false)
  const [ending, setEnding] = useState<SalaryPart | null>(null)
  const editKey = useOpenKey(editing)
  const addKey = useOpenKey(adding)

  if (people.isError) return <ErrorState message={people.error.message} onRetry={() => void people.refetch()} />
  const p = people.data
  if (!p || list.isPending) return <SkeletonRows rows={5} />
  const active = !!list.data?.some((x) => x.id === id)
  const serverPage = `/employees/${encodeURIComponent(p.employeeId)}`
  const editInApp = 'address' in p
  const toggle = async (action: 'activate' | 'deactivate') => {
    await postForm(`${serverPage}/${action}`, {})
    await refresh()
    toast.success(action === 'activate' ? 'Activated' : 'Deactivated')
  }

  return (
    <>
      <p className="font-medium">{p.name}</p>
      <p className="text-caption text-muted">{[p.jobTitle, p.department].filter(Boolean).join(', ')}</p>
      {!active && <StatusDot>Inactive</StatusDot>}

      <KeyValue
        className="mt-3"
        items={(
          [
            ['Left as', p.employmentStatus === 'ACTIVE' ? null : STATUS[p.employmentStatus]],
            ['Contract', EMPLOYMENT[p.employmentType]],
            ['First day', formatDate(p.hireDate)],
            ['Last day', p.resignDate && formatDate(p.resignDate)],
            ['Tax status', `${ptkpWords(p.ptkpStatus)}`],
            ['NPWP', p.npwp && mask(p.npwp)],
            ['NIK', p.nikKtp && mask(p.nikKtp)],
            ['BPJS health', p.bpjsKesehatanNumber && mask(p.bpjsKesehatanNumber)],
            ['BPJS work', p.bpjsKetenagakerjaanNumber && mask(p.bpjsKetenagakerjaanNumber)],
            ['Email', p.email],
            ['Phone', p.phone],
            ['Number', p.employeeId],
          ] as const
        )
          .filter(([, v]) => v)
          .map(([label, value]) => ({ label, value }))}
      />
      <Button asChild variant="link" className="px-0">
        <a href={serverPage}>Bank account, address and login</a>
      </Button>

      <section className="mt-4">
        <div className="flex items-center justify-between">
          <h3 className="text-section">Salary parts</h3>
          {can('EMPLOYEE_EDIT') && (
            <Button variant="link" size="sm" className="px-0" onClick={() => setAdding(true)}>
              Add part
            </Button>
          )}
        </div>
        {p.salaryComponents.length === 0 ? (
          <p className="py-1 text-muted">None.</p>
        ) : (
          <ul className="divide-y divide-line">
            {p.salaryComponents.map((part) => (
              <li key={part.id} className="py-2">
                <div className="flex justify-between gap-3">
                  <span>{part.componentName}</span>
                  <Money value={part.amount} />
                </div>
                <div className="flex justify-between gap-3 text-caption text-muted">
                  <span>
                    From {formatDate(part.effectiveDate)}
                    {part.endDate && ` to ${formatDate(part.endDate)}`}
                  </span>
                  {!part.endDate && can('EMPLOYEE_EDIT') && part.effectiveDate <= today() && (
                    <Button variant="link" size="sm" className="h-auto px-0" onClick={() => setEnding(part)}>
                      Stop today
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-1 text-caption text-muted">A payroll run does not use these parts yet. It uses one base salary for everyone.</p>
      </section>

      {can('EMPLOYEE_EDIT') && (
        <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-3">
          {editInApp ? (
            <Button variant="secondary" onClick={() => setEditing(true)}>
              Edit
            </Button>
          ) : (
            <Button asChild variant="secondary">
              <a href={`${serverPage}/edit`}>Edit</a>
            </Button>
          )}
          {active ? (
            <Button variant="ghost" onClick={() => setAsking(true)}>
              Deactivate
            </Button>
          ) : (
            <Button variant="ghost" onClick={() => void toggle('activate').catch((e: Error) => toast.error(e.message))}>
              Activate
            </Button>
          )}
        </div>
      )}

      {editKey > 0 && <PersonForm key={`e${editKey}`} open={editing} onClose={() => setEditing(false)} person={p} onSaved={() => setEditing(false)} />}
      {addKey > 0 && <PartSheet key={`a${addKey}`} open={adding} onClose={() => setAdding(false)} personId={id} />}
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        destructive
        title="Deactivate this person?"
        description="New payroll runs leave this person out. Old runs stay. You can activate again."
        confirmLabel="Deactivate"
        onConfirm={() => toggle('deactivate')}
      />
      <ConfirmDialog
        open={ending !== null}
        onOpenChange={(o) => !o && setEnding(null)}
        title="Stop this salary part today?"
        description={`${ending?.componentName ?? ''} ends today.`}
        confirmLabel="Stop"
        onConfirm={async () => {
          await api(`/api/employees/${id}/salary-components/${ending!.id}`, {
            method: 'PUT',
            body: { salaryComponentId: ending!.salaryComponentId, amount: ending!.amount, effectiveDate: ending!.effectiveDate, endDate: today() },
          })
          await refresh()
        }}
      />
    </>
  )
}
