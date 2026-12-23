// Forms for one step (milestone) and one payment term of a project.
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { ConfirmDialog, DateField, Field, FormSheet, MoneyInput, Segmented } from '@/components/kit'
import { Button } from '@/components/ui/button'
import { fieldStyles, Input, Textarea } from '@/components/ui/input'
import { api, ApiError } from '@/lib/api'
import { formatRp } from '@/lib/format'
import { useRefresh } from '../shared/data'
import { type Milestone, type ProjectDetail, type Term, TRIGGER } from './data'

function DeleteButton({ url, what, onDone }: { url: string; what: string; onDone: () => void }) {
  const refresh = useRefresh()
  const [asking, setAsking] = useState(false)
  return (
    <>
      <Button variant="link" className="self-start px-0 text-bad" onClick={() => setAsking(true)}>
        Delete this {what}
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        destructive
        title={`Delete this ${what}?`}
        description="It is removed from the project."
        confirmLabel="Delete"
        onConfirm={async () => {
          await api(url, { method: 'DELETE' })
          await refresh()
          onDone()
        }}
      />
    </>
  )
}

export function MilestoneForm({ open, onClose, projectId, milestone }: { open: boolean; onClose: () => void; projectId: string; milestone?: Milestone }) {
  const refresh = useRefresh()
  const [name, setName] = useState(milestone?.name ?? '')
  const [weight, setWeight] = useState(milestone?.weightPercent?.toString() ?? '')
  const [target, setTarget] = useState(milestone?.targetDate ?? '')
  const [description, setDescription] = useState(milestone?.description ?? '')
  const [tried, setTried] = useState(false)
  const url = `/api/numa/projects/${projectId}/milestones${milestone ? `/${milestone.id}` : ''}`
  const badWeight = !!weight && !/^(100|\d{1,2})$/.test(weight)
  const save = useMutation({
    mutationFn: () =>
      api(url, {
        method: milestone ? 'PUT' : 'POST',
        body: { sequence: milestone?.sequence, name: name.trim(), description, weightPercent: Number(weight || 0), targetDate: target || null },
      }),
    onSuccess: async () => {
      await refresh()
      toast.success('Saved')
      onClose()
    },
  })
  return (
    <FormSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={milestone ? 'Edit step' : 'New step'}
      onSubmit={() => {
        setTried(true)
        if (name.trim() && !badWeight) save.mutate()
      }}
      busy={save.isPending}
      error={save.error?.message}
      dirty={!save.isSuccess && name !== (milestone?.name ?? '')}
    >
      <Field label="Name" error={tried && !name.trim() ? 'Enter a name.' : undefined}>
        {(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} maxLength={255} />}
      </Field>
      <Field label="Share of the project (%)" error={badWeight ? 'Enter 0 to 100.' : undefined} hint="The progress adds up the shares of the steps that are done.">
        {(id) => <Input id={id} inputMode="numeric" value={weight} onChange={(e) => setWeight(e.target.value)} />}
      </Field>
      <Field label="Planned date">{(id) => <DateField id={id} value={target} onChange={setTarget} />}</Field>
      <Field label="Description">{(id) => <Textarea id={id} value={description} onChange={(e) => setDescription(e.target.value)} />}</Field>
      {milestone && <DeleteButton url={url} what="step" onDone={onClose} />}
    </FormSheet>
  )
}

export function TermForm({ open, onClose, detail, term }: { open: boolean; onClose: () => void; detail: ProjectDetail; term?: Term }) {
  const refresh = useRefresh()
  const price = detail.project.contractValue
  const [name, setName] = useState(term?.name ?? '')
  const [by, setBy] = useState<'percent' | 'amount'>(term ? (term.percentage != null ? 'percent' : 'amount') : price ? 'percent' : 'amount')
  const [percent, setPercent] = useState(term?.percentage?.toString() ?? '')
  const [amount, setAmount] = useState<number | null>(term?.amount ?? null)
  const [trigger, setTrigger] = useState<Term['dueTrigger']>(term?.dueTrigger ?? 'ON_SIGNING')
  const [milestone, setMilestone] = useState(term?.milestoneId ?? '')
  const [date, setDate] = useState(term?.dueDate ?? '')
  const [tried, setTried] = useState(false)
  const url = `/api/numa/projects/${detail.project.id}/payment-terms${term ? `/${term.id}` : ''}`
  const pct = Number(percent.replace(',', '.'))

  const problems: Record<string, string> = {}
  if (!name.trim()) problems.name = 'Enter a name.'
  if (by === 'percent' && !(pct > 0 && pct <= 100)) problems.value = 'Enter 1 to 100.'
  if (by === 'amount' && !amount) problems.value = 'Enter the amount.'
  if (trigger === 'ON_MILESTONE' && !milestone) problems.milestone = 'Choose a step.'
  if (trigger === 'FIXED_DATE' && !date) problems.date = 'Choose a date.'
  const errors: Record<string, string> = { ...(tried ? problems : {}) }

  const save = useMutation({
    mutationFn: () =>
      api(url, {
        method: term ? 'PUT' : 'POST',
        body: {
          sequence: term?.sequence,
          name: name.trim(),
          percentage: by === 'percent' ? pct : null,
          amount: by === 'amount' ? amount : null,
          dueTrigger: trigger,
          milestoneId: trigger === 'ON_MILESTONE' ? milestone : null,
          dueDate: trigger === 'FIXED_DATE' ? date : null,
        },
      }),
    onSuccess: async () => {
      await refresh()
      toast.success('Saved')
      onClose()
    },
    onError: (e) => e instanceof ApiError && setTried(true),
  })
  return (
    <FormSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={term ? 'Edit payment' : 'New payment'}
      amounts
      onSubmit={() => {
        setTried(true)
        if (Object.keys(problems).length === 0) save.mutate()
      }}
      busy={save.isPending}
      error={save.error?.message}
      dirty={!save.isSuccess && name !== (term?.name ?? '')}
    >
      <Field label="Name" error={errors.name}>
        {(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} maxLength={255} placeholder="Down payment" />}
      </Field>
      <Segmented
        label="How much"
        options={[
          { value: 'percent', label: 'Percent of price' },
          { value: 'amount', label: 'Fixed amount' },
        ]}
        value={by}
        onChange={setBy}
      />
      {by === 'percent' ? (
        <Field label="Percent" error={errors.value} hint={price && pct > 0 ? formatRp((price * pct) / 100) : undefined}>
          {(id) => <Input id={id} inputMode="decimal" value={percent} onChange={(e) => setPercent(e.target.value)} />}
        </Field>
      ) : (
        <Field label="Amount" error={errors.value}>
          {(id) => <MoneyInput id={id} value={amount} onChange={setAmount} />}
        </Field>
      )}
      <Field label="The customer pays">
        {(id) => (
          <select id={id} value={trigger} onChange={(e) => setTrigger(e.target.value as Term['dueTrigger'])} className={fieldStyles}>
            {Object.entries(TRIGGER).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        )}
      </Field>
      {trigger === 'ON_MILESTONE' && (
        <Field label="Step" error={errors.milestone} hint={detail.milestones.length === 0 ? 'Add a step to the project first.' : undefined}>
          {(id) => (
            <select id={id} value={milestone} onChange={(e) => setMilestone(e.target.value)} className={fieldStyles}>
              <option value="">Choose</option>
              {detail.milestones.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}
      {trigger === 'FIXED_DATE' && (
        <Field label="Date" error={errors.date}>
          {(id) => <DateField id={id} value={date} onChange={setDate} />}
        </Field>
      )}
      {term && term.invoices.length === 0 && <DeleteButton url={url} what="payment" onDone={onClose} />}
    </FormSheet>
  )
}
