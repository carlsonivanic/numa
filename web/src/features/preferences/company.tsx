import { useMutation, useQuery } from '@tanstack/react-query'
import { CaretDown, CaretRight } from '@phosphor-icons/react'
import { type FormEvent, type ReactNode, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ErrorState, Field, Group, PickerField, Section, SkeletonRows } from '@/components/kit'
import { Button } from '@/components/ui/button'
import { fieldStyles, Input, Textarea } from '@/components/ui/input'
import { useAccounts, usable, useRefresh } from '@/features/sales/shared/data'
import { api, ApiError } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { useSession } from '@/lib/session'
import type { AccountType } from '@/lib/types'

interface CompanyData {
  companyName: string
  companyAddress: string | null
  companyPhone: string | null
  companyEmail: string | null
  taxId: string | null
  npwp: string | null
  nitku: string | null
  fiscalYearStartMonth: number
  currencyCode: string | null
  signingOfficerName: string | null
  signingOfficerTitle: string | null
  industry: string | null
  quotationValidityDays: number
  quotationDefaultTerms: string | null
  receivableAccountId: string | null
  payableAccountId: string | null
  outputTaxAccountId: string | null
  inputTaxAccountId: string | null
  isPkp: boolean | null
  pkpSince: string | null
  logoUrl: string | null
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DEFAULTS: [key: 'receivableAccountId' | 'payableAccountId' | 'outputTaxAccountId' | 'inputTaxAccountId', label: string, type: AccountType][] = [
  ['receivableAccountId', 'Money customers owe you goes to', 'ASSET'],
  ['payableAccountId', 'Money you owe vendors goes to', 'LIABILITY'],
  ['outputTaxAccountId', 'PPN on sales goes to', 'LIABILITY'],
  ['inputTaxAccountId', 'PPN on purchases goes to', 'ASSET'],
]

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Section title={title}>
      <Group className="grid gap-4 p-4 md:grid-cols-2 md:p-5">{children}</Group>
    </Section>
  )
}

function CompanyForm({ saved }: { saved: CompanyData }) {
  const { can } = useSession()
  const refresh = useRefresh()
  const accounts = useAccounts()
  const edit = can('SETTINGS_EDIT')
  const [form, setForm] = useState(saved)
  const [books, setBooks] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const patch = (next: Partial<CompanyData>) => setForm({ ...form, ...next })
  const [broken, setBroken] = useState(false)
  const save = useMutation({
    mutationFn: () => {
      // The logo and PKP fields are read only; everything else is sent back.
      const body: Partial<CompanyData> = { ...form }
      for (const key of ['isPkp', 'pkpSince', 'logoUrl'] as const) delete body[key]
      return api<CompanyData>('/api/numa/settings/company', { method: 'PUT', body })
    },
    onSuccess: async () => {
      await refresh()
      toast.success('Saved')
    },
  })
  const logo = useMutation({
    mutationFn: (upload: File | null) => {
      if (!upload) return api<CompanyData>('/api/numa/settings/company/logo', { method: 'DELETE' })
      const body = new FormData()
      body.set('file', upload)
      return api<CompanyData>('/api/numa/settings/company/logo', { method: 'POST', body })
    },
    onSuccess: async (next) => {
      setBroken(false)
      patch({ logoUrl: next.logoUrl })
      await refresh()
      toast.success('Saved')
    },
    onError: (e) => toast.error(e.message),
  })
  const errors = save.error instanceof ApiError ? save.error.fieldErrors : {}
  const text = (key: keyof CompanyData, label: string, options: { wide?: boolean; type?: string; hint?: string } = {}) => (
    <Field label={label} error={errors[key]} hint={options.hint} className={options.wide ? 'md:col-span-2' : ''}>
      {(id) => <Input id={id} type={options.type} value={(form[key] as string | null) ?? ''} onChange={(e) => patch({ [key]: e.target.value })} />}
    </Field>
  )
  const submit = (e: FormEvent) => {
    e.preventDefault()
    save.mutate()
  }
  return (
    <form onSubmit={submit} className="max-w-2xl">
      <fieldset disabled={!edit}>
        <Card title="Company">
          {text('companyName', 'Company name', { wide: true })}
          <Field label="Address" className="md:col-span-2">
            {(id) => <Textarea id={id} value={form.companyAddress ?? ''} onChange={(e) => patch({ companyAddress: e.target.value })} />}
          </Field>
          {text('companyPhone', 'Phone', { type: 'tel' })}
          {text('companyEmail', 'Email', { type: 'email' })}
        </Card>

        <Section title="Logo">
          <Group className="flex flex-wrap items-center gap-4 p-4 md:p-5">
            {form.logoUrl && !broken ? (
              <img src={`${form.logoUrl}?v=${logo.submittedAt}`} alt="Company logo" className="h-14 max-w-48 object-contain" onError={() => setBroken(true)} />
            ) : (
              <p className="text-muted">{broken ? 'The logo file is missing. Add it again.' : 'No logo yet. It prints on quotes and invoices.'}</p>
            )}
            {edit && (
              <div className="flex gap-2 md:ml-auto">
                <input
                  ref={file}
                  type="file"
                  accept="image/png,image/jpeg,image/gif,image/webp"
                  hidden
                  onChange={(e) => {
                    const picked = e.target.files?.[0]
                    if (picked) logo.mutate(picked)
                    e.target.value = ''
                  }}
                />
                <Button variant="secondary" disabled={logo.isPending} onClick={() => file.current?.click()}>
                  {logo.isPending ? 'Uploading…' : form.logoUrl ? 'Change logo' : 'Add logo'}
                </Button>
                {form.logoUrl && (
                  <Button variant="ghost" disabled={logo.isPending} onClick={() => logo.mutate(null)}>
                    Remove
                  </Button>
                )}
              </div>
            )}
          </Group>
        </Section>

        <Card title="Tax identity">
          {text('npwp', 'NPWP')}
          {text('nitku', 'NITKU')}
          {text('taxId', 'Other tax number')}
          <Field label="PKP (charges PPN)">
            {(id) => (
              <p id={id} className="flex min-h-10 items-center">
                {saved.isPkp ? `Yes${saved.pkpSince ? `, since ${formatDate(saved.pkpSince)}` : ''}` : 'No'}
                <a href="/tax-profile" className="ml-3 font-medium text-primary">
                  Change in Tax profile
                </a>
              </p>
            )}
          </Field>
        </Card>

        <Card title="Quotes and invoices">
          {text('signingOfficerName', 'Signer name')}
          {text('signingOfficerTitle', 'Signer title')}
          <Field label="A quote is valid for (days)" error={errors.quotationValidityDays}>
            {(id) => (
              <Input
                id={id}
                inputMode="numeric"
                value={form.quotationValidityDays || ''}
                onChange={(e) => patch({ quotationValidityDays: Number(e.target.value.replace(/\D/g, '')) })}
              />
            )}
          </Field>
          <Field label="Default terms on a quote" className="md:col-span-2">
            {(id) => <Textarea id={id} value={form.quotationDefaultTerms ?? ''} onChange={(e) => patch({ quotationDefaultTerms: e.target.value })} />}
          </Field>
        </Card>

        <Section>
          <Group>
            {/* A plain button inside a disabled fieldset would not open for a reader. */}
            <div
              role="button"
              tabIndex={0}
              aria-expanded={books}
              onClick={() => setBooks(!books)}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setBooks(!books))}
              className="press-row flex min-h-13 cursor-pointer items-center gap-2 rounded-lg px-4 text-row"
            >
              {books ? <CaretDown size={14} weight="bold" /> : <CaretRight size={14} weight="bold" />}
              Bookkeeping
            </div>
            {books && (
              <div className="grid gap-4 border-t border-line p-4 md:grid-cols-2 md:p-5">
                <Field label="Financial year starts in">
                  {(id) => (
                    <select id={id} value={form.fiscalYearStartMonth} onChange={(e) => patch({ fiscalYearStartMonth: Number(e.target.value) })} className={fieldStyles}>
                      {MONTHS.map((m, i) => (
                        <option key={m} value={i + 1}>
                          {m}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                {text('currencyCode', 'Currency')}
                {text('industry', 'Industry', { wide: true })}
                {accounts.data &&
                  DEFAULTS.map(([key, label, type]) => {
                    const current = accounts.data.find((a) => a.id === form[key])
                    return (
                      <Field key={key} label={label}>
                        {(id) =>
                          edit ? (
                            <PickerField
                              id={id}
                              title={label}
                              queryKey={['default-account', type]}
                              value={current ? { id: current.id, label: current.name } : null}
                              onChange={(o) => patch({ [key]: o.id })}
                              load={async (q) =>
                                usable(accounts.data)
                                  .filter((a) => a.type === type && `${a.code} ${a.name}`.toLowerCase().includes(q.toLowerCase()))
                                  .map((a) => ({ id: a.id, label: a.name, hint: a.code }))
                              }
                            />
                          ) : (
                            <p id={id}>{current?.name ?? 'Not set'}</p>
                          )
                        }
                      </Field>
                    )
                  })}
              </div>
            )}
          </Group>
        </Section>
      </fieldset>

      {save.error && (
        <p role="alert" className="mb-3 rounded-md bg-bad-soft px-3 py-2 text-caption text-bad">
          {save.error.message}
        </p>
      )}
      {edit ? (
        <Button type="submit" size="lg" disabled={save.isPending} className="max-md:w-full">
          {save.isPending ? 'Saving…' : 'Save company'}
        </Button>
      ) : (
        <p className="text-muted">Only an owner can change these settings.</p>
      )}
    </form>
  )
}

export function Company() {
  const query = useQuery({ queryKey: ['company'], queryFn: () => api<CompanyData>('/api/numa/settings/company') })
  if (query.isError)
    return (
      <Group>
        <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
      </Group>
    )
  if (!query.data)
    return (
      <Group className="max-w-2xl">
        <SkeletonRows rows={7} />
      </Group>
    )
  return <CompanyForm saved={query.data} />
}
