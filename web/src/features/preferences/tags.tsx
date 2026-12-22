import { useQuery } from '@tanstack/react-query'
import { Tag as TagIcon } from '@phosphor-icons/react'
import { EmptyState, ErrorState, Group, ListRow, Section, SkeletonRows } from '@/components/kit'
import { api } from '@/lib/api'

interface Tag {
  id: string
  code: string
  name: string
  typeId: string
  typeName: string
}

export function Tags() {
  const query = useQuery({ queryKey: ['tags'], queryFn: () => api<Tag[]>('/api/numa/tags') })
  const types = [...new Map(query.data?.map((t) => [t.typeId, t.typeName])).entries()]
  return (
    <div className="max-w-2xl">
      {query.isError ? (
        <Group className="mb-6">
          <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        </Group>
      ) : !query.data ? (
        <Group className="mb-6">
          <SkeletonRows rows={3} />
        </Group>
      ) : !types.length ? (
        <Group className="mb-6">
          <EmptyState icon={TagIcon} title="No tags yet" body="Tags group entries, for example by branch or event." />
        </Group>
      ) : (
        types.map(([typeId, typeName]) => (
          <Section key={typeId} title={typeName}>
            <Group>
              {query.data
                .filter((t) => t.typeId === typeId)
                .map((t) => (
                  <ListRow key={t.id} title={t.name} value={<span className="text-muted">{t.code}</span>} />
                ))}
            </Group>
          </Section>
        ))
      )}
      <Section>
        <Group>
          <ListRow href="/tags/types" title="Add or change tags" subtitle="This page is in Indonesian." chevron />
        </Group>
      </Section>
    </div>
  )
}
