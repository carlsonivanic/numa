import { NotBuilt } from '@/components/shell/stub'

const tabs = [
  { to: '/purchases', label: 'Bills', end: true },
  { to: '/purchases/vendors', label: 'Vendors' },
  { to: '/purchases/owe', label: 'You owe' },
]

export default function PurchasesPage() {
  return <NotBuilt title="Purchases" tabs={tabs} />
}
