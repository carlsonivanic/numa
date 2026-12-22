import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Field, FormSheet, PickerField } from '@/components/kit'
import { Input, Textarea } from '@/components/ui/input'
import { api, ApiError } from '@/lib/api'
import { type PartyType, useAccounts, usable, useRefresh } from './data'

/** A customer or vendor as its own endpoint returns it. */
export interface PartyRecord {
  id: string
  code: string
  name: string
  contactPerson: string | null
  email: string | null
  phone: string | null
  address: string | null
  notes: string | null
  npwp?: string | null
  nik?: string | null
  nitku: string | null
  idType: string | null
  active: boolean
  // Vendor only. NPWP and NIK come back masked.
  npwpMasked?: string | null
  nikMasked?: string | null
  defaultExpenseAccountId?: string | null
  defaultExpenseAccountCode?: string | null
  paymentTermDays?: number | null
  bankName?: string | null
  bankAccountNumber?: string | null
  bankAccountName?: string | null
}

export const PARTY_WORD: Record<PartyType, string> = { client: 'customer', vendor: 'vendor' }
export const partyApi = (type: PartyType) => `/api/${type}s`

const NPWP = /^(\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3}|\d{16})$/
const autoCode = (type: PartyType) => `${type === 'client' ? 'C' : 'V'}-${Date.now().toString(36).toUpperCase()}`

/** Create or change a customer or vendor. */
export function PartyForm({
  type,
  open,
  onClose,
  party,
  initialName = '',
  onSaved,
}: {
  type: PartyType
  open: boolean
  onClose: () => void
  party?: PartyRecord
  initialName?: string
  onSaved: (saved: PartyRecord) => void
}) {
  const vendor = type === 'vendor'
  const word = PARTY_WORD[type]
  const refresh = useRefresh()
  const accounts = useAccounts()
  const expenses = usable(accounts.data ?? []).filter((a) => a.type === 'EXPENSE')
  const [initial] = useState(() => ({
    code: party?.code ?? autoCode(type),
    name: party?.name ?? initialName,
    contactPerson: party?.contactPerson ?? '',
    email: party?.email ?? '',
    phone: party?.phone ?? '',
    address: party?.address ?? '',
    notes: party?.notes ?? '',
    npwp: vendor ? '' : (party?.npwp ?? ''),
    nik: vendor ? '' : (party?.nik ?? ''),
    expenseCode: party?.defaultExpenseAccountCode ?? '',
    days: party?.paymentTermDays?.toString() ?? '',
    bankName: party?.bankName ?? '',
    bankAccountNumber: party?.bankAccountNumber ?? '',
    bankAccountName: party?.bankAccountName ?? '',
  }))
  const [form, setForm] = useState(initial)
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({})
  const [tried, setTried] = useState(false)
  const set = (key: keyof typeof initial) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const category = expenses.find((a) => a.code === form.expenseCode)

  const save = useMutation({
    mutationFn: () => {
      const { expenseCode, days, bankName, bankAccountNumber, bankAccountName, ...base } = form
      // PUT replaces every field, so start from the record and keep what this form does not show.
      const body = {
        ...party,
        ...base,
        email: base.email.trim(),
        npwp: base.npwp.trim(),
        nik: base.nik.trim(),
        idType: party?.idType ?? 'TIN',
        ...(vendor && {
          defaultExpenseAccountCode: expenseCode || null,
          paymentTermDays: days ? Number(days) : null,
          bankName,
          bankAccountNumber,
          bankAccountName,
        }),
      }
      return api<PartyRecord>(party ? `${partyApi(type)}/${party.id}` : partyApi(type), { method: party ? 'PUT' : 'POST', body })
    },
    onSuccess: async (saved) => {
      await refresh()
      toast.success(party ? 'Saved' : `${word[0].toUpperCase()}${word.slice(1)} added`)
      onSaved(saved)
    },
    onError: (e) => e instanceof ApiError && setServerErrors(e.fieldErrors),
  })

  const problems = () => {
    const next: Record<string, string> = {}
    if (!form.name.trim()) next.name = 'Enter a name.'
    if (!form.code.trim()) next.code = 'Enter a code.'
    if (form.email.trim() && !/^\S+@\S+\.\S+$/.test(form.email.trim())) next.email = 'This email address is not complete.'
    if (!vendor && form.npwp.trim() && !NPWP.test(form.npwp.trim())) next.npwp = 'Enter 16 digits, or the form 00.000.000.0-000.000.'
    // The server masks a vendor's numbers. Saving without them would erase them.
    if (party?.npwpMasked && !form.npwp.trim()) next.npwp = 'Type the NPWP again to keep it.'
    if (party?.nikMasked && !form.nik.trim()) next.nik = 'Type the NIK again to keep it.'
    if (form.days && !/^\d{1,3}$/.test(form.days)) next.days = 'Enter a number of days.'
    return next
  }
  const errors: Record<string, string> = { ...serverErrors, ...(tried ? problems() : {}) }
  const submit = () => {
    setTried(true)
    setServerErrors({})
    if (Object.keys(problems()).length === 0) save.mutate()
  }

  const text = (key: keyof typeof initial, label: string, props: React.ComponentProps<typeof Input> = {}, hint?: string) => (
    <Field label={label} error={errors[key]} hint={hint}>
      {(id) => <Input id={id} value={form[key]} onChange={set(key)} aria-invalid={!!errors[key]} {...props} />}
    </Field>
  )

  return (
    <FormSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={party ? `Edit ${word}` : `New ${word}`}
      submitLabel={party ? 'Save' : `Add ${word}`}
      onSubmit={submit}
      busy={save.isPending}
      error={save.error?.message}
      dirty={!save.isSuccess && JSON.stringify(form) !== JSON.stringify({ ...initial })}
    >
      {text('name', 'Name', { autoComplete: 'off', maxLength: 255 })}
      {text('contactPerson', 'Contact person', { maxLength: 255 })}
      <div className="grid gap-4 sm:grid-cols-2">
        {text('email', 'Email', { type: 'email', autoCapitalize: 'none', maxLength: 255 })}
        {text('phone', 'Phone', { type: 'tel', maxLength: 50 })}
      </div>
      <Field label="Address">{(id) => <Textarea id={id} value={form.address} onChange={set('address')} />}</Field>
      {text('npwp', 'NPWP (tax number)', { inputMode: 'numeric', maxLength: 20 }, party?.npwpMasked ? `The saved number ends in ${party.npwpMasked.slice(-4)}.` : undefined)}
      {party?.nikMasked && text('nik', 'NIK', { inputMode: 'numeric', maxLength: 16 }, `The saved number ends in ${party.nikMasked.slice(-4)}.`)}
      {vendor && (
        <>
          {accounts.data && (
            <Field label="Usual expense category">
              {(id) => (
                <PickerField
                  id={id}
                  title="Expense category"
                  queryKey={['expense-categories']}
                  value={category ? { id: category.code, label: category.name } : null}
                  onChange={(o) => setForm((f) => ({ ...f, expenseCode: o.id }))}
                  load={async (q) => expenses.filter((a) => a.name.toLowerCase().includes(q.toLowerCase())).map((a) => ({ id: a.code, label: a.name }))}
                />
              )}
            </Field>
          )}
          {text('days', 'Days to pay a bill', { inputMode: 'numeric' }, 'Sets the due date of new bills.')}
          <div className="grid gap-4 sm:grid-cols-2">
            {text('bankName', 'Bank', { maxLength: 100 })}
            {text('bankAccountNumber', 'Account number', { inputMode: 'numeric', maxLength: 50 })}
          </div>
          {text('bankAccountName', 'Account holder', { maxLength: 255 })}
        </>
      )}
      <details>
        <summary className="flex min-h-9 cursor-pointer items-center font-medium text-primary">More details</summary>
        <div className="flex flex-col gap-4 pt-2">
          {text('code', 'Code', { maxLength: 50, autoCapitalize: 'characters' }, 'Numa made this code. You can change it.')}
          <Field label="Notes">{(id) => <Textarea id={id} value={form.notes} onChange={set('notes')} />}</Field>
        </div>
      </details>
    </FormSheet>
  )
}
