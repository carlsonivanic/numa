import { useLocation } from 'react-router'
import { PageHeader } from '@/components/kit'
import { DocPanel } from '@/features/sales/shared/doc-detail'
import { TxPanel } from '../money/txn'
import { Explore } from './explore'
import { Overview } from './overview'
import { Reports } from './reports'

const tabs = [
  { to: '/insights', label: 'Overview', end: true },
  { to: '/insights/explore', label: 'Explore' },
  { to: '/insights/reports', label: 'Reports' },
]

export default function InsightsPage() {
  const { pathname } = useLocation()
  const view = pathname.split('/')[2]
  return (
    <>
      <PageHeader title="Insights" tabs={tabs} />
      {view === 'explore' ? (
        <Explore />
      ) : view === 'reports' ? (
        <>
          <Reports />
          <TxPanel />
          <DocPanel />
        </>
      ) : (
        <Overview />
      )}
    </>
  )
}
