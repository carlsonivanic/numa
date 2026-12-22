import { useMutation, useQuery } from '@tanstack/react-query'
import { DownloadSimple, Receipt } from '@phosphor-icons/react'
import { useState } from 'react'
import { toast } from 'sonner'
import { EmptyState, ErrorState, Field, FormSheet, Group, KeyValue, ListRow, Money, PageHeader, Section, SkeletonRows } from '@/components/kit'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { api, ApiError } from '@/lib/api'
import { formatRp, parseDate } from '@/lib/format'
import { useSession } from '@/lib/session'

interface Payslip {
  id: string
  period: string
  grossSalary: number
  pph21: number
  netPay: number
  pdfUrl: string
}
interface Profile {
  name: string
  email: string | null
  jobTitle: string | null
  department: string | null
  phone: string | null
  address: string | null
  bankName: string | null
  bankAccountNumber: string | null
  bankAccountName: string | null
}

const month = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' })
/** 404 = this user is not linked to an employee. */
const unlinked = (e: unknown) => e instanceof ApiError && e.status === 404

function ProfileForm({ profile, open, onClose }: { profile: Profile; open: boolean; onClose: () => void }) {
  const [initial] = useState(() => ({
    phone: profile.phone ?? '',
    address: profile.address ?? '',
    bankName: profile.bankName ?? '',
    bankAccountNumber: profile.bankAccountNumber ?? '',
    bankAccountName: profile.bankAccountName ?? '',
  }))
  const [form, setForm] = useState(initial)
  const set = (key: keyof typeof initial) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const query = useQuery({ queryKey: ['me', 'profile'], queryFn: () => api<Profile>('/api/numa/me/profile') })
  const save = useMutation({
    mutationFn: () => api('/api/numa/me/profile', { method: 'PUT', body: form }),
    onSuccess: async () => {
      await query.refetch()
      toast.success('Saved')
      onClose()
    },
  })
  const text = (key: keyof typeof initial, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <Field label={label} error={save.error instanceof ApiError ? save.error.fieldErrors[key] : undefined}>
      {(id) => <Input id={id} value={form[key]} onChange={set(key)} {...props} />}
    </Field>
  )
  return (
    <FormSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Edit my details"
      onSubmit={() => save.mutate()}
      busy={save.isPending}
      error={save.error?.message}
      dirty={!save.isSuccess && JSON.stringify(form) !== JSON.stringify(initial)}
    >
      {text('phone', 'Phone', { type: 'tel' })}
      <Field label="Address">{(id) => <Textarea id={id} value={form.address} onChange={set('address')} />}</Field>
      {text('bankName', 'Bank')}
      {text('bankAccountNumber', 'Account number', { inputMode: 'numeric' })}
      {text('bankAccountName', 'Account holder')}
    </FormSheet>
  )
}

export default function MePage() {
  const { can } = useSession()
  const [editing, setEditing] = useState(false)
  const [formKey, setFormKey] = useState(0)
  const slips = useQuery({
    queryKey: ['me', 'payslips'],
    retry: false,
    // The server needs a year. shortcut: the last 5 years; add a year picker for older slips.
    queryFn: async () => {
      const now = new Date().getFullYear()
      const year = (n: number) => api<Payslip[]>(`/api/numa/me/payslips?year=${now - n}`)
      // One request first: a login with no employee gets one 404, not five.
      const first = await year(0)
      return [first, ...(await Promise.all([1, 2, 3, 4].map(year)))].flat()
    },
  })
  const profile = useQuery({
    queryKey: ['me', 'profile'],
    queryFn: () => api<Profile>('/api/numa/me/profile'),
    enabled: slips.isSuccess && can('OWN_PROFILE_VIEW'),
    retry: false,
  })

  if (unlinked(slips.error)) {
    return (
      <>
        <PageHeader title="My pay" />
        <Group>
          <EmptyState icon={Receipt} title="Your login is not linked to a person yet" body="Ask your company to link your login to your name in Team." />
        </Group>
      </>
    )
  }

  const rows = [...(slips.data ?? [])].sort((a, b) => b.period.localeCompare(a.period))
  const latest = rows[0]
  const years = [...new Set(rows.map((r) => r.period.slice(0, 4)))]
  const p = profile.data

  return (
    <>
      <PageHeader title="My pay" />
      {latest && (
        <Group className="mb-6 p-4 md:p-5">
          <p className="text-caption font-medium text-muted">Take-home, {month.format(parseDate(latest.period))}</p>
          <Money value={latest.netPay} size="hero" className="block" />
          <p className="text-caption text-muted">
            Gross {formatRp(latest.grossSalary)}, PPh 21 {formatRp(latest.pph21)}
          </p>
          <Button asChild className="mt-3 max-md:w-full">
            <a href={latest.pdfUrl}>Payslip PDF</a>
          </Button>
        </Group>
      )}
      <div className="grid grid-cols-1 items-start gap-x-6 lg:grid-cols-2">
        <div>
          <Section title="Payslips">
            <Group>
              {slips.isPending ? (
                <SkeletonRows rows={4} />
              ) : slips.isError ? (
                <ErrorState message={slips.error.message} onRetry={() => void slips.refetch()} />
              ) : rows.length === 0 ? (
                <EmptyState icon={Receipt} title="No payslips yet" body="Your payslips show here after payroll is in the books." />
              ) : (
                rows.map((r) => (
                  <ListRow
                    key={r.id}
                    href={r.pdfUrl}
                    title={month.format(parseDate(r.period))}
                    subtitle={`Gross ${formatRp(r.grossSalary)}`}
                    value={<Money value={r.netPay} />}
                    meta={
                      <span className="inline-flex items-center gap-1 text-primary">
                        <DownloadSimple size={14} /> PDF
                      </span>
                    }
                  />
                ))
              )}
            </Group>
          </Section>
          {years.length > 0 && (
            <Section title="Tax slips (bukti potong 1721-A1)">
              <Group>
                {years.map((y) => (
                  <ListRow key={y} href={`/self-service/bukti-potong/${y}/pdf`} title={`Year ${y}`} value={<span className="text-primary">PDF</span>} />
                ))}
              </Group>
            </Section>
          )}
        </div>
        {can('OWN_PROFILE_VIEW') && (
          <Section
            title="My details"
            action={
              p &&
              can('OWN_PROFILE_EDIT') && (
                <Button
                  variant="link"
                  size="sm"
                  className="px-0"
                  onClick={() => {
                    setFormKey((k) => k + 1)
                    setEditing(true)
                  }}
                >
                  Edit
                </Button>
              )
            }
          >
            <Group className="px-4 py-1">
              {profile.isPending ? (
                <SkeletonRows rows={3} />
              ) : profile.isError ? (
                <ErrorState message={profile.error.message} onRetry={() => void profile.refetch()} />
              ) : (
                <KeyValue
                  items={[
                    ['Name', p!.name],
                    ['Job', [p!.jobTitle, p!.department].filter(Boolean).join(', ')],
                    ['Email', p!.email],
                    ['Phone', p!.phone],
                    ['Address', p!.address],
                    ['Bank', [p!.bankName, p!.bankAccountNumber].filter(Boolean).join(' ')],
                    ['Account holder', p!.bankAccountName],
                  ].map(([label, value]) => ({ label, value: value || <span className="text-muted">Not set</span> }))}
                />
              )}
            </Group>
          </Section>
        )}
      </div>
      {p && formKey > 0 && <ProfileForm key={formKey} profile={p} open={editing} onClose={() => setEditing(false)} />}
    </>
  )
}
