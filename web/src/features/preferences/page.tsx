import { NotBuilt } from '@/components/shell/stub'

const tabs = [
  { to: '/preferences', label: 'Company', end: true },
  { to: '/preferences/bank-accounts', label: 'Bank accounts' },
  { to: '/preferences/categories', label: 'Categories' },
  { to: '/preferences/months', label: 'Months' },
  { to: '/preferences/users', label: 'Users' },
  { to: '/preferences/tools', label: 'Tools' },
]

export default function PreferencesPage() {
  return <NotBuilt title="Settings" tabs={tabs} />
}
