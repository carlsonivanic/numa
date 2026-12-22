import { useState } from 'react'
import { EmptyState, Group, ListRow, SearchField, Section } from '@/components/kit'
import { useSession } from '@/lib/session'
import { toolGroups } from './tools-data'

export function Tools() {
  const { can } = useSession()
  const [search, setSearch] = useState('')
  const groups = toolGroups(can, search)
  return (
    <div>
      <SearchField value={search} onChange={setSearch} placeholder="Search tools" className="mb-2 max-w-md" />
      <p className="mb-4 px-1 text-caption text-muted">These pages are in Indonesian.</p>
      {groups.length === 0 && (
        <Group>
          <EmptyState title="No tool matches" body="Try another word." />
        </Group>
      )}
      <div className="gap-x-6 lg:columns-2">
        {groups.map((g) => (
          <Section key={g.title} title={g.title} className="break-inside-avoid-column">
            <Group>
              {g.tools.map((t) => (
                <ListRow key={t.href} href={t.href} title={t.name} subtitle={<span className="whitespace-normal">{t.text}</span>} chevron />
              ))}
            </Group>
          </Section>
        ))}
      </div>
    </div>
  )
}
