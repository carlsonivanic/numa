import { useMutation, useQuery } from '@tanstack/react-query'
import { Bank as BankIcon, Plus } from '@phosphor-icons/react'
import { useState } from 'react'
import { toast } from 'sonner'
import {
  ConfirmDialog, DetailPanel, EmptyState, ErrorState, Field, FormSheet, Group, KeyValue, ListRow, PickerField, Section, SkeletonRows,
  StatusDot, useDetailParam,
} from '@/components/kit'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAccounts, useOpenKey, usable, useRefresh } from '@/features/sales/shared/data'
import { api, ApiError } from '@/lib/api'
import { useSession } from '@/lib/session'

interface Bank {
  id: string
  bankName: string
  bankBranch: string | null
  accountNumber: string
  accountName: string
  currencyCode: string
  isDefault: boolean
  active: boolean
  glAccountId: string | null
  glAccountName: string | null
}

const useBanks = () => useQuery({ queryKey: ['banks'], queryFn: () => api<Bank[]>('/api/numa/settings/bank-accounts') })

function BankForm({ bank, open, onClose }: { bank?: Bank; open: boolean; onClose: () => void }) {
  const refresh = useRefresh()
  const accounts = useAccounts()
  const [form, setForm] = useState({
    bankName: bank?.bankName ?? '',
    bankBranch: bank?.bankBranch ?? '',
    accountNumber: bank?.accountNumber ?? '',
    accountName: bank?.accountName ?? '',
    currencyCode: bank?.currencyCode ?? 'IDR',
    isDefault: bank?.isDefault ?? false,
  })
  const [gl, setGl] = useState(bank?.glAccountId ? { id: bank.glAccountId, label: bank.glAccountName ?? '' } : null)
  const [dirty, setDirty] = useState(false)
  const save = useMutation({
    mutationFn: () =>
      api(bank ? `/api/numa/settings/bank-accounts/${bank.id}` : '/api/numa/settings/bank-accounts', {
        method: bank ? 'PUT' : 'POST',
        body: { ...form, glAccountId: gl?.id ?? null },
      }),
    onSuccess: async () => {
      await refresh()
      toast.success('Saved')
      onClose()
    },
  })
  const errors = save.error instanceof ApiError ? save.error.fieldErrors : {}
  const text = (key: 'bankName' | 'bankBranch' | 'accountNumber' | 'accountName' | 'currencyCode', label: string) => (
    <Field label={label} error={errors[key]}>
      {(id) => (
        <Input
          id={id}
          value={form[key]}
          inputMode={key === 'accountNumber' ? 'numeric' : undefined}
          onChange={(e) => {
            setForm({ ...form, [key]: e.target.value })
            setDirty(true)
          }}
        />
      )}
    </Field>
  )
  return (
    <FormSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={bank ? 'Edit bank account' : 'New bank account'}
      dirty={dirty}
      busy={save.isPending}
      error={save.error?.message}
      onSubmit={() => save.mutate()}
    >
      {text('bankName', 'Bank')}
      {text('accountNumber', 'Account number')}
      {text('accountName', 'Name on the account')}
      {text('bankBranch', 'Branch (optional)')}
      {text('currencyCode', 'Currency')}
      {accounts.data && (
        <Field label="Account in the books" hint="Money in this account counts as cash.">
          {(id) => (
            <PickerField
              id={id}
              title="Account in the books"
              queryKey={['bank-gl']}
              value={gl}
              onChange={(o) => {
                setGl(o)
                setDirty(true)
              }}
              load={async (q) =>
                usable(accounts.data)
                  .filter((a) => a.type === 'ASSET' && `${a.code} ${a.name}`.toLowerCase().includes(q.toLowerCase()))
                  .sort((a, b) => Number(b.isCashBank) - Number(a.isCashBank) || a.code.localeCompare(b.code))
                  .map((a) => ({ id: a.id, label: a.name, hint: a.code }))
              }
            />
          )}
        </Field>
      )}
      <label className="flex min-h-11 items-center gap-2">
        <input
          type="checkbox"
          checked={form.isDefault}
          onChange={(e) => {
            setForm({ ...form, isDefault: e.target.checked })
            setDirty(true)
          }}
          className="size-4 accent-primary"
        />
        Use this account by default
      </label>
    </FormSheet>
  )
}

function BankDetail({ id, onDeleted }: { id: string; onDeleted: () => void }) {
  const { can } = useSession()
  const refresh = useRefresh()
  const banks = useBanks()
  const [editing, setEditing] = useState(false)
  const editKey = useOpenKey(editing)
  const [asking, setAsking] = useState(false)
  const act = useMutation({
    mutationFn: (action: string) => api(`/api/numa/settings/bank-accounts/${id}/${action}`, { method: 'POST' }),
    onSuccess: async () => {
      await refresh()
      toast.success('Saved')
    },
    onError: (e) => toast.error(e.message),
  })
  if (!banks.data) return <SkeletonRows rows={4} />
  const bank = banks.data.find((b) => b.id === id)
  if (!bank) return <EmptyState title="This bank account does not exist" />
  return (
    <>
      <p className="text-section">{bank.bankName}</p>
      <KeyValue
        className="mt-2"
        items={[
          { label: 'Account number', value: bank.accountNumber },
          { label: 'Name', value: bank.accountName },
          ...(bank.bankBranch ? [{ label: 'Branch', value: bank.bankBranch }] : []),
          { label: 'Currency', value: bank.currencyCode },
          { label: 'In the books', value: bank.glAccountName ?? 'Not linked' },
          { label: 'Status', value: bank.active ? (bank.isDefault ? 'Default account' : 'Active') : 'Inactive' },
        ]}
      />
      {can('SETTINGS_EDIT') && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setEditing(true)}>
            Edit
          </Button>
          {!bank.isDefault && bank.active && (
            <Button variant="secondary" disabled={act.isPending} onClick={() => act.mutate('default')}>
              Make default
            </Button>
          )}
          <Button variant="secondary" disabled={act.isPending} onClick={() => act.mutate(bank.active ? 'deactivate' : 'activate')}>
            {bank.active ? 'Deactivate' : 'Activate'}
          </Button>
          <Button variant="ghost" className="text-bad" onClick={() => setAsking(true)}>
            Delete
          </Button>
        </div>
      )}
      {editKey > 0 && <BankForm key={editKey} bank={bank} open={editing} onClose={() => setEditing(false)} />}
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        destructive
        title="Delete this bank account?"
        description="It disappears from quotes, invoices and bank matching. The account in the books and its entries stay."
        confirmLabel="Delete"
        onConfirm={async () => {
          await api(`/api/numa/settings/bank-accounts/${id}`, { method: 'DELETE' })
          onDeleted()
          await refresh()
          toast.success('Deleted')
        }}
      />
    </>
  )
}

export function Banks() {
  const { can } = useSession()
  const banks = useBanks()
  const accounts = useAccounts()
  const detail = useDetailParam('bank')
  const [adding, setAdding] = useState(false)
  const addKey = useOpenKey(adding)
  const cash = accounts.data?.filter((a) => a.isCashBank && !a.isHeader && a.active) ?? []
  const add = can('SETTINGS_EDIT') && (
    <Button variant="soft" onClick={() => setAdding(true)}>
      <Plus size={16} weight="bold" /> New bank account
    </Button>
  )
  return (
    <div className="max-w-2xl">
      <Section title="Bank accounts" action={!!banks.data?.length && add}>
        <Group>
          {banks.isError ? (
            <ErrorState message={banks.error.message} onRetry={() => void banks.refetch()} />
          ) : !banks.data ? (
            <SkeletonRows rows={2} />
          ) : !banks.data.length ? (
            <EmptyState icon={BankIcon} title="No bank accounts yet" body="Add the accounts your customers pay into." action={add || undefined} />
          ) : (
            banks.data.map((b) => (
              <ListRow
                key={b.id}
                onClick={() => detail.open(b.id)}
                selected={detail.id === b.id}
                title={`${b.bankName} ${b.accountNumber}`}
                subtitle={b.accountName}
                value={!b.active ? <StatusDot>Inactive</StatusDot> : b.isDefault && <StatusDot tone="primary">Default</StatusDot>}
                chevron
              />
            ))
          )}
        </Group>
      </Section>
      {cash.length > 0 && (
        <Section title="Accounts that count as cash">
          <Group>
            {cash.map((a) => (
              <ListRow key={a.id} to={can('REPORT_VIEW') ? `/insights/explore?account=${a.id}` : undefined} title={a.name} chevron={can('REPORT_VIEW')} />
            ))}
          </Group>
          <p className="px-1 pt-2 text-caption text-muted">
            "Cash now" on Home adds these up. To add one, link it to a bank account, or turn on "Counts as cash or bank" in Categories.
          </p>
        </Section>
      )}
      <DetailPanel param="bank" title="Bank account">
        {(id) => <BankDetail key={id} id={id} onDeleted={detail.close} />}
      </DetailPanel>
      {addKey > 0 && <BankForm key={addKey} open={adding} onClose={() => setAdding(false)} />}
    </div>
  )
}
