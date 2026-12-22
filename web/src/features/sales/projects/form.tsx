import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { DateField, Field, FormSheet, MoneyInput, PickerField, type PickerOption } from '@/components/kit'
import { Input, Textarea } from '@/components/ui/input'
import { api, ApiError } from '@/lib/api'
import { useRefresh } from '../shared/data'
import type { ProjectDetail } from './data'

export function ProjectForm({
  open,
  onClose,
  detail,
  onSaved,
}: {
  open: boolean
  onClose: () => void
  detail?: ProjectDetail
  onSaved: (saved: ProjectDetail) => void
}) {
  const refresh = useRefresh()
  const project = detail?.project
  const [initial] = useState(() => ({
    name: project?.name ?? '',
    code: project?.code ?? `PRJ-${Date.now().toString(36).toUpperCase()}`,
    description: detail?.description ?? '',
    startDate: project?.startDate ?? '',
    endDate: project?.endDate ?? '',
  }))
  const [form, setForm] = useState(initial)
  const [client, setClient] = useState<PickerOption | null>(project?.clientId ? { id: project.clientId, label: project.clientName! } : null)
  const [value, setValue] = useState<number | null>(project?.contractValue ?? null)
  const [budget, setBudget] = useState<number | null>(project?.budgetAmount ?? null)
  const [tried, setTried] = useState(false)
  const set = (key: keyof typeof initial) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const save = useMutation({
    mutationFn: () =>
      api<ProjectDetail>(project ? `/api/numa/projects/${project.id}` : '/api/numa/projects', {
        method: project ? 'PUT' : 'POST',
        body: {
          ...form,
          name: form.name.trim(),
          startDate: form.startDate || null,
          endDate: form.endDate || null,
          clientId: client?.id ?? null,
          contractValue: value,
          budgetAmount: budget,
        },
      }),
    onSuccess: async (saved) => {
      await refresh()
      toast.success(project ? 'Saved' : 'Project added')
      onSaved(saved)
    },
  })
  const problems: Record<string, string> = {}
  if (!form.name.trim()) problems.name = 'Enter a name.'
  if (!form.code.trim()) problems.code = 'Enter a code.'
  if (form.startDate && form.endDate && form.endDate < form.startDate) problems.endDate = 'The end is before the start.'
  const errors: Record<string, string> = { ...(save.error instanceof ApiError ? save.error.fieldErrors : {}), ...(tried ? problems : {}) }

  return (
    <FormSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={project ? 'Edit project' : 'New project'}
      submitLabel={project ? 'Save' : 'Add project'}
      onSubmit={() => {
        setTried(true)
        if (Object.keys(problems).length === 0) save.mutate()
      }}
      busy={save.isPending}
      error={save.error?.message}
      dirty={
        !save.isSuccess &&
        (JSON.stringify(form) !== JSON.stringify(initial) || value !== (project?.contractValue ?? null) || (client?.id ?? null) !== (project?.clientId ?? null))
      }
    >
      <Field label="Name" error={errors.name}>
        {(id) => <Input id={id} value={form.name} onChange={set('name')} maxLength={255} aria-invalid={!!errors.name} />}
      </Field>
      <Field label="Customer" hint="You need a customer to make invoices.">
        {(id) => (
          <PickerField
            id={id}
            title="Customer"
            placeholder="No customer"
            queryKey={['client', 'project']}
            value={client}
            onChange={setClient}
            load={async (q) =>
              (await api<{ items: { id: string; name: string }[] }>(`/api/clients?size=30&search=${encodeURIComponent(q)}`)).items.map((c) => ({
                id: c.id,
                label: c.name,
              }))
            }
          />
        )}
      </Field>
      <Field label="Price agreed">{(id) => <MoneyInput id={id} value={value} onChange={setValue} />}</Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Start">{(id) => <DateField id={id} value={form.startDate} onChange={(v) => setForm((f) => ({ ...f, startDate: v }))} />}</Field>
        <Field label="End" error={errors.endDate}>
          {(id) => <DateField id={id} value={form.endDate} onChange={(v) => setForm((f) => ({ ...f, endDate: v }))} />}
        </Field>
      </div>
      <details>
        <summary className="flex min-h-9 cursor-pointer items-center font-medium text-primary">More details</summary>
        <div className="flex flex-col gap-4 pt-2">
          <Field label="Cost budget">{(id) => <MoneyInput id={id} value={budget} onChange={setBudget} />}</Field>
          <Field label="Description">{(id) => <Textarea id={id} value={form.description} onChange={set('description')} />}</Field>
          <Field label="Code" error={errors.code} hint={project ? undefined : 'Numa made this code. You can change it.'}>
            {(id) => <Input id={id} value={form.code} onChange={set('code')} maxLength={50} />}
          </Field>
        </div>
      </details>
    </FormSheet>
  )
}
