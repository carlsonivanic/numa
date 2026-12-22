import { NotBuilt } from '@/components/shell/stub'

const tabs = [
  { to: '/sales', label: 'Quotes and invoices', end: true },
  { to: '/sales/customers', label: 'Customers' },
  { to: '/sales/owed', label: 'Owed to you' },
  { to: '/sales/projects', label: 'Projects' },
]

export default function SalesPage() {
  return <NotBuilt title="Sales" tabs={tabs} />
}
