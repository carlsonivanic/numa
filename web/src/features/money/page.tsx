import { NotBuilt } from '@/components/shell/stub'

const tabs = [
  { to: '/money', label: 'Activity', end: true },
  { to: '/money/accounts', label: 'Accounts' },
  { to: '/money/matching', label: 'Bank matching' },
  { to: '/money/scheduled', label: 'Scheduled' },
]

export default function MoneyPage() {
  return <NotBuilt title="Money" tabs={tabs} />
}
