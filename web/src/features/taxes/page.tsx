import { useLocation } from 'react-router'
import { EmptyState, Group, PageHeader } from '@/components/kit'
import { useSession } from '@/lib/session'
import { Detail } from './detail'
import { Filings } from './filings'
import { Overview } from './overview'

export default function TaxesPage() {
  const { can } = useSession()
  const view = useLocation().pathname.split('/')[2]
  const tabs = [
    ...(can('TAX_REPORT_VIEW') ? [{ to: '/taxes', label: 'Overview', end: true }] : []),
    ...(can('TAX_CALENDAR_VIEW') ? [{ to: '/taxes/filings', label: 'Filings' }] : []),
    ...(can('TAX_EXPORT') ? [{ to: '/taxes/ppn', label: 'PPN' }, { to: '/taxes/pph', label: 'PPh' }] : []),
  ]
  const current = view ?? (can('TAX_REPORT_VIEW') ? 'overview' : 'filings')
  const allowed =
    current === 'overview' ? can('TAX_REPORT_VIEW') : current === 'filings' ? can('TAX_CALENDAR_VIEW') : can('TAX_EXPORT')
  return (
    <>
      <PageHeader title="Taxes" tabs={tabs} />
      {!allowed ? (
        <Group>
          <EmptyState title="You do not have access to this" body="Ask the owner of your company account." />
        </Group>
      ) : current === 'filings' ? (
        <Filings />
      ) : current === 'ppn' || current === 'pph' ? (
        <Detail key={current} tax={current} />
      ) : (
        <Overview />
      )}
    </>
  )
}
