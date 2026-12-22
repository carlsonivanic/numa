import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { DateField, Field, FormSheet } from '@/components/kit'
import { fieldStyles, Input, Textarea } from '@/components/ui/input'
import { today, useRefresh } from '@/features/sales/shared/data'
import { api, ApiError } from '@/lib/api'
import { EMPLOYMENT, type Person, PTKP, ptkpWords, STATUS } from './data'

const NPWP = /^[0-9.-]{15,20}$/
const STEPS = ['Who', 'Job', 'Tax and BPJS', 'Bank account']
const FIELD_STEP: Record<string, number> = { name: 0, employeeId: 0, email: 0, hireDate: 1, npwp: 2, nikKtp: 2, bankAccountNumber: 3 }

/** A new person, or a change, in four short steps. */
export function PersonForm({ open, onClose, person, onSaved }: { open: boolean; onClose: () => void; person?: Person; onSaved: (p: Person) => void }) {
  const refresh = useRefresh()
  const [initial] = useState(() => ({
    name: person?.name ?? '',
    employeeId: person?.employeeId ?? `E-${Date.now().toString(36).toUpperCase()}`,
    email: person?.email ?? '',
    phone: person?.phone ?? '',
    address: person?.address ?? '',
    jobTitle: person?.jobTitle ?? '',
    department: person?.department ?? '',
    hireDate: person?.hireDate ?? today(),
    employmentType: person?.employmentType ?? 'PERMANENT',
    employmentStatus: person?.employmentStatus ?? 'ACTIVE',
    resignDate: person?.resignDate ?? '',
    ptkpStatus: person?.ptkpStatus ?? 'TK_0',
    npwp: person?.npwp ?? '',
    nikKtp: person?.nikKtp ?? '',
    bpjsKesehatanNumber: person?.bpjsKesehatanNumber ?? '',
    bpjsKetenagakerjaanNumber: person?.bpjsKetenagakerjaanNumber ?? '',
    bankName: person?.bankName ?? '',
    bankAccountNumber: person?.bankAccountNumber ?? '',
    bankAccountName: person?.bankAccountName ?? '',
    notes: person?.notes ?? '',
  }))
  const [form, setForm] = useState(initial)
  const [step, setStep] = useState(0)
  const [tried, setTried] = useState(false)
  const set = (key: keyof typeof initial) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))

  // The server masks these numbers and keeps the stored one when the field is missing.
  const typed = (key: 'npwp' | 'nikKtp' | 'bankAccountNumber') => (person && form[key] === initial[key] ? undefined : form[key].trim())

  const save = useMutation({
    mutationFn: () =>
      api<Person>(person ? `/api/employees/${person.id}` : '/api/employees', {
        method: person ? 'PUT' : 'POST',
        body: {
          ...form,
          name: form.name.trim(),
          resignDate: form.resignDate || null,
          npwp: typed('npwp'),
          nikKtp: typed('nikKtp'),
          bankAccountNumber: typed('bankAccountNumber'),
        },
      }),
    onSuccess: async (saved) => {
      await refresh()
      toast.success(person ? 'Saved' : 'Person added')
      onSaved(saved)
    },
    onError: (e) => {
      const first = e instanceof ApiError ? Object.keys(e.fieldErrors)[0] : undefined
      if (first && first in FIELD_STEP) setStep(FIELD_STEP[first])
    },
  })

  const problems: Record<string, string> = {}
  if (!form.name.trim()) problems.name = 'Enter a name.'
  if (!form.employeeId.trim()) problems.employeeId = 'Enter a number.'
  if (form.email.trim() && !/^\S+@\S+\.\S+$/.test(form.email.trim())) problems.email = 'This email address is not complete.'
  if (!form.hireDate) problems.hireDate = 'Choose a date.'
  if (typed('npwp') && !NPWP.test(typed('npwp')!)) problems.npwp = 'Enter 15 or 16 digits.'
  if (typed('nikKtp') && !/^\d{16}$/.test(typed('nikKtp')!)) problems.nikKtp = 'Enter 16 digits.'
  const errors: Record<string, string> = { ...(save.error instanceof ApiError ? save.error.fieldErrors : {}), ...(tried ? problems : {}) }
  const last = step === STEPS.length - 1

  const next = () => {
    setTried(true)
    if (Object.keys(problems).some((key) => FIELD_STEP[key] === step)) return
    if (!last) {
      setTried(false)
      setStep(step + 1)
    } else if (Object.keys(problems).length === 0) save.mutate()
    else setStep(Math.min(...Object.keys(problems).map((k) => FIELD_STEP[k])))
  }

  const text = (key: keyof typeof initial, label: string, props: React.ComponentProps<typeof Input> = {}, hint?: string) => (
    <Field label={label} error={errors[key]} hint={hint}>
      {(id) => <Input id={id} value={form[key]} onChange={set(key)} aria-invalid={!!errors[key]} {...props} />}
    </Field>
  )
  const choice = (key: keyof typeof initial, label: string, options: [string, string][], hint?: string) => (
    <Field label={label} hint={hint}>
      {(id) => (
        <select id={id} value={form[key]} onChange={set(key)} className={fieldStyles}>
          {options.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      )}
    </Field>
  )

  return (
    <FormSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={person ? 'Edit person' : 'New person'}
      submitLabel={last ? (person ? 'Save' : 'Add person') : 'Next'}
      secondary={step > 0 ? { label: 'Back', onClick: () => setStep(step - 1) } : undefined}
      onSubmit={next}
      busy={save.isPending}
      error={save.error?.message}
      dirty={!save.isSuccess && JSON.stringify(form) !== JSON.stringify(initial)}
    >
      <p className="text-caption font-medium text-muted" aria-live="polite">
        Step {step + 1} of {STEPS.length}: {STEPS[step]}
      </p>
      {step === 0 && (
        <>
          {text('name', 'Full name', { autoComplete: 'off', maxLength: 255 })}
          {text('email', 'Email', { type: 'email', autoCapitalize: 'none' })}
          {text('phone', 'Phone', { type: 'tel' })}
          <Field label="Address">{(id) => <Textarea id={id} value={form.address} onChange={set('address')} />}</Field>
          {text('employeeId', 'Employee number', { maxLength: 20 }, person ? undefined : 'Numa made this number. You can change it.')}
        </>
      )}
      {step === 1 && (
        <>
          {text('jobTitle', 'Job', { maxLength: 100 })}
          {text('department', 'Team', { maxLength: 100 })}
          <Field label="First day" error={errors.hireDate}>
            {(id) => <DateField id={id} value={form.hireDate} onChange={(v) => setForm((f) => ({ ...f, hireDate: v }))} />}
          </Field>
          {choice('employmentType', 'Contract', Object.entries(EMPLOYMENT))}
          {person && (
            <>
              {choice('employmentStatus', 'Status', Object.entries(STATUS))}
              {form.employmentStatus !== 'ACTIVE' && (
                <Field label="Last day">{(id) => <DateField id={id} value={form.resignDate} onChange={(v) => setForm((f) => ({ ...f, resignDate: v }))} />}</Field>
              )}
            </>
          )}
        </>
      )}
      {step === 2 && (
        <>
          {choice('ptkpStatus', 'Tax status (PTKP)', PTKP.map((c) => [c, `${ptkpWords(c)} (${c.replace(/_(?=\d)/, '/').replace('_', '/')})`]), 'It sets how much income is free of tax.')}
          {text('npwp', 'NPWP (tax number)', { inputMode: 'numeric', maxLength: 20 })}
          {text('nikKtp', 'NIK (identity card number)', { inputMode: 'numeric', maxLength: 16 })}
          {text('bpjsKesehatanNumber', 'BPJS health number', { inputMode: 'numeric' })}
          {text('bpjsKetenagakerjaanNumber', 'BPJS work number', { inputMode: 'numeric' })}
        </>
      )}
      {step === 3 && (
        <>
          {text('bankName', 'Bank', { maxLength: 100 })}
          {text('bankAccountNumber', 'Account number', { inputMode: 'numeric', maxLength: 50 })}
          {text('bankAccountName', 'Name on the account', { maxLength: 255 })}
          <Field label="Notes">{(id) => <Textarea id={id} value={form.notes} onChange={set('notes')} />}</Field>
        </>
      )}
    </FormSheet>
  )
}
