import { NotBuilt } from '@/components/shell/stub'

const tabs = [
  { to: '/stock', label: 'Products', end: true },
  { to: '/stock/movements', label: 'Movements' },
  { to: '/stock/equipment', label: 'Equipment' },
]

export default function StockPage() {
  return <NotBuilt title="Stock" tabs={tabs} />
}
