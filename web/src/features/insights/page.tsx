import { NotBuilt } from '@/components/shell/stub'

const tabs = [
  { to: '/insights', label: 'Overview', end: true },
  { to: '/insights/explore', label: 'Explore' },
  { to: '/insights/reports', label: 'Reports' },
]

export default function InsightsPage() {
  return <NotBuilt title="Insights" tabs={tabs} />
}
