import { NotBuilt } from '@/components/shell/stub'

const tabs = [
  { to: '/team', label: 'People', end: true },
  { to: '/team/payroll', label: 'Payroll' },
]

export default function TeamPage() {
  return <NotBuilt title="Team" tabs={tabs} />
}
