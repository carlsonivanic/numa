import { useMutation, useQuery } from '@tanstack/react-query'
import { Plus } from '@phosphor-icons/react'
import { useState } from 'react'
import { toast } from 'sonner'
import {
  type Column, ConfirmDialog, DataList, DetailPanel, EmptyState, ErrorState, Field, FormSheet, KeyValue, SkeletonRows, StatusDot,
  useDetailParam, usePagedList,
} from '@/components/kit'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useOpenKey, useRefresh } from '@/features/sales/shared/data'
import { api, ApiError } from '@/lib/api'
import { useSession } from '@/lib/session'

interface User {
  id: string
  username: string
  fullName: string
  email: string | null
  active: boolean
  roles: string[]
  mfaEnabled: boolean
  passwordChangeRequired: boolean
}

const ROLES: Record<string, [name: string, can: string]> = {
  ADMIN: ['Administrator', 'Everything, and also users.'],
  OWNER: ['Owner', 'All business work. Cannot manage users.'],
  ACCOUNTANT: ['Accountant', 'Books, taxes, reports and payroll. Cannot change company settings.'],
  STAFF: ['Staff', 'Sees sales, purchases, stock and reports. Money they record stays a draft.'],
  AUDITOR: ['Auditor', 'Reads the books and reports. Changes nothing.'],
  CONSULTANT: ['Tax consultant', 'Reads like an auditor and answers open decisions.'],
  EMPLOYEE: ['Employee', 'Sees only their own payslips and profile.'],
}
const roleNames = (u: User) => u.roles.map((r) => ROLES[r]?.[0] ?? r).join(', ')

function UserForm({ user, open, onClose, onSaved }: { user?: User; open: boolean; onClose: () => void; onSaved: (id: string) => void }) {
  const refresh = useRefresh()
  const [form, setForm] = useState({ fullName: user?.fullName ?? '', username: user?.username ?? '', email: user?.email ?? '', password: '' })
  const [roles, setRoles] = useState<string[]>(user?.roles ?? [])
  const [dirty, setDirty] = useState(false)
  const [tried, setTried] = useState(false)
  const save = useMutation({
    mutationFn: () =>
      api<User>(user ? `/api/numa/users/${user.id}` : '/api/numa/users', {
        method: user ? 'PUT' : 'POST',
        body: { username: form.username.trim(), fullName: form.fullName.trim(), email: form.email.trim() || null, roles, ...(user ? {} : { password: form.password }) },
      }),
    onSuccess: async (saved) => {
      await refresh()
      toast.success(user ? 'Saved' : 'User added')
      onClose()
      onSaved(saved.id)
    },
  })
  const errors = save.error instanceof ApiError ? save.error.fieldErrors : {}
  const missing = {
    fullName: !form.fullName.trim() && 'Type a name.',
    username: form.username.trim().length < 3 && 'At least 3 characters.',
    password: !user && !form.password && 'Type a first password.',
    roles: !roles.length && 'Choose at least one role.',
  }
  const text = (key: keyof typeof form, label: string, type = 'text', hint?: string) => (
    <Field label={label} hint={hint} error={errors[key] ?? (tried ? missing[key as 'fullName'] || undefined : undefined)}>
      {(id) => (
        <Input
          id={id}
          type={type}
          autoComplete={key === 'password' ? 'new-password' : 'off'}
          autoCapitalize={key === 'username' ? 'none' : undefined}
          value={form[key]}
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
      title={user ? 'Edit user' : 'New user'}
      submitLabel={user ? 'Save' : 'Add user'}
      dirty={dirty}
      busy={save.isPending}
      error={save.error?.message}
      onSubmit={() => (Object.values(missing).some(Boolean) ? setTried(true) : save.mutate())}
    >
      {text('fullName', 'Full name')}
      {text('username', 'Username')}
      {text('email', 'Email (optional)', 'email')}
      {!user && text('password', 'First password', 'password', 'They must change it at the first sign-in.')}
      <fieldset>
        <legend className="mb-1 text-caption font-medium text-muted">Role</legend>
        {Object.entries(ROLES).map(([role, [name, what]]) => (
          <label key={role} className="flex min-h-12 items-start gap-3 border-t border-line py-2 first:border-t-0">
            <input
              type="checkbox"
              className="mt-1 size-4 accent-primary"
              checked={roles.includes(role)}
              onChange={(e) => {
                setRoles(e.target.checked ? [...roles, role] : roles.filter((r) => r !== role))
                setDirty(true)
              }}
            />
            <span>
              <span className="block font-medium">{name}</span>
              <span className="block text-caption text-muted">{what}</span>
            </span>
          </label>
        ))}
        {tried && missing.roles && (
          <p role="alert" className="text-caption text-bad">
            {missing.roles}
          </p>
        )}
      </fieldset>
    </FormSheet>
  )
}

function PasswordForm({ user, open, onClose }: { user: User; open: boolean; onClose: () => void }) {
  const refresh = useRefresh()
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const save = useMutation({
    mutationFn: () => api(`/api/numa/users/${user.id}/reset-password`, { method: 'POST', body: { newPassword: next, confirmPassword: again } }),
    onSuccess: async () => {
      await refresh()
      toast.success('Password changed')
      onClose()
    },
  })
  return (
    <FormSheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title="Reset password"
      submitLabel="Set password"
      dirty={!!next}
      busy={save.isPending}
      error={save.error?.message}
      onSubmit={() => next && again && save.mutate()}
    >
      <p className="text-muted">{user.fullName} must change this password at the next sign-in.</p>
      <Field label="New password">{(id) => <Input id={id} type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />}</Field>
      <Field label="New password again">{(id) => <Input id={id} type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />}</Field>
    </FormSheet>
  )
}

function UserDetail({ id, onDeleted }: { id: string; onDeleted: () => void }) {
  const { can, session } = useSession()
  const refresh = useRefresh()
  const query = useQuery({ queryKey: ['user', id], queryFn: () => api<User>(`/api/numa/users/${id}`) })
  const [form, setForm] = useState<'edit' | 'password' | null>(null)
  const editKey = useOpenKey(form === 'edit')
  const passwordKey = useOpenKey(form === 'password')
  const [asking, setAsking] = useState<'toggle' | 'mfa' | 'delete' | null>(null)
  if (query.isError) return <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
  const u = query.data
  if (!u) return <SkeletonRows rows={5} />
  const me = u.username === session?.user?.username
  const ask = {
    toggle: {
      title: u.active ? `Deactivate ${u.fullName}?` : `Activate ${u.fullName}?`,
      text: u.active ? 'They cannot sign in any more. Their entries stay.' : 'They can sign in again.',
      label: u.active ? 'Deactivate' : 'Activate',
    },
    mfa: { title: 'Reset two-step login?', text: 'They sign in with the password only, until they set it up again.', label: 'Reset' },
    delete: { title: `Delete ${u.fullName}?`, text: 'The user is removed. To keep the history readable, deactivate instead.', label: 'Delete' },
  }
  return (
    <>
      <p className="text-section">{u.fullName}</p>
      <KeyValue
        className="mt-2"
        items={[
          { label: 'Username', value: u.username },
          { label: 'Email', value: u.email ?? 'None' },
          { label: 'Role', value: roleNames(u) },
          { label: 'Two-step login', value: u.mfaEnabled ? 'On' : 'Off' },
          { label: 'Status', value: <StatusDot tone={u.active ? 'good' : 'neutral'}>{u.active ? 'Active' : 'Inactive'}</StatusDot> },
        ]}
      />
      <div className="mt-4 flex flex-wrap gap-2">
        {can('USER_EDIT') && (
          <>
            <Button variant="secondary" onClick={() => setForm('edit')}>
              Edit
            </Button>
            {me ? (
              <Button variant="secondary" asChild>
                <a href="/account/password">Change my password</a>
              </Button>
            ) : (
              <>
                <Button variant="secondary" onClick={() => setForm('password')}>
                  Reset password
                </Button>
                {u.mfaEnabled && (
                  <Button variant="secondary" onClick={() => setAsking('mfa')}>
                    Reset two-step login
                  </Button>
                )}
                <Button variant="secondary" onClick={() => setAsking('toggle')}>
                  {u.active ? 'Deactivate' : 'Activate'}
                </Button>
              </>
            )}
          </>
        )}
        {can('USER_DELETE') && !me && (
          <Button variant="ghost" className="text-bad" onClick={() => setAsking('delete')}>
            Delete
          </Button>
        )}
      </div>
      {editKey > 0 && <UserForm key={editKey} user={u} open={form === 'edit'} onClose={() => setForm(null)} onSaved={() => {}} />}
      {passwordKey > 0 && <PasswordForm key={passwordKey} user={u} open={form === 'password'} onClose={() => setForm(null)} />}
      <ConfirmDialog
        open={!!asking}
        onOpenChange={(o) => !o && setAsking(null)}
        destructive={asking !== 'toggle' || u.active}
        title={asking ? ask[asking].title : ''}
        description={asking ? ask[asking].text : ''}
        confirmLabel={asking ? ask[asking].label : 'OK'}
        onConfirm={async () => {
          if (asking === 'delete') {
            await api(`/api/numa/users/${id}`, { method: 'DELETE' })
            onDeleted()
          } else await api(`/api/numa/users/${id}/${asking === 'mfa' ? 'mfa-reset' : 'toggle-active'}`, { method: 'POST' })
          await refresh()
          toast.success('Saved')
        }}
      />
    </>
  )
}

export function Users() {
  const { can } = useSession()
  const detail = useDetailParam('user')
  const list = usePagedList<User>(['users'], '/api/numa/users')
  const [adding, setAdding] = useState(false)
  const addKey = useOpenKey(adding)
  const columns: Column<User>[] = [
    { key: 'name', header: 'Name', slot: 'title', cell: (u) => <span className="font-medium">{u.fullName}</span> },
    { key: 'role', header: 'Role', slot: 'subtitle', cell: roleNames },
    { key: 'status', header: 'Status', slot: 'value', align: 'right', cell: (u) => <StatusDot tone={u.active ? 'good' : 'neutral'}>{u.active ? 'Active' : 'Inactive'}</StatusDot> },
  ]
  return (
    <div className="max-w-3xl">
      {can('USER_CREATE') && (
        <div className="mb-3 flex justify-end">
          <Button variant="soft" onClick={() => setAdding(true)}>
            <Plus size={16} weight="bold" /> New user
          </Button>
        </div>
      )}
      <DataList
        label="Users"
        {...list}
        columns={columns}
        rowKey={(u) => u.id}
        selectedKey={detail.id}
        onRowClick={(u) => detail.open(u.id)}
        empty={<EmptyState title="No users" />}
      />
      <DetailPanel param="user" title="User">
        {(id) => <UserDetail key={id} id={id} onDeleted={detail.close} />}
      </DetailPanel>
      {addKey > 0 && <UserForm key={addKey} open={adding} onClose={() => setAdding(false)} onSaved={detail.open} />}
    </div>
  )
}
