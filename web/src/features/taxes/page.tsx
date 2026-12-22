import { NotBuilt } from '@/components/shell/stub'

const tabs = [
  { to: '/taxes', label: 'Overview', end: true },
  { to: '/taxes/filings', label: 'Filings' },
  { to: '/taxes/ppn', label: 'PPN' },
  { to: '/taxes/pph', label: 'PPh' },
]

export default function TaxesPage() {
  return <NotBuilt title="Taxes" tabs={tabs} />
}
