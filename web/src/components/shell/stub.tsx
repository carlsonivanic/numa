import { Hammer } from '@phosphor-icons/react'
import { useSearchParams } from 'react-router'
import { EmptyState } from '@/components/kit/feedback'
import { Group, PageHeader } from '@/components/kit/page'
import type { TabItem } from '@/components/kit/tabs'
import { NEW_ACTIONS } from './nav'

/** Placeholder until a feature is built. */
export function NotBuilt({ title, tabs }: { title: string; tabs?: TabItem[] }) {
  const [params] = useSearchParams()
  const action = NEW_ACTIONS.find((a) => a.to.endsWith(`?new=${params.get('new')}`))
  return (
    <>
      <PageHeader title={title} tabs={tabs} />
      <Group>
        <EmptyState icon={Hammer} title="Not built yet" body={action ? `You can not add a new ${action.label.toLowerCase()} here yet.` : 'This page comes in a later step.'} />
      </Group>
    </>
  )
}
