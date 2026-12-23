import { Group, ListRow, PageHeader, Section } from '@/components/kit/page'
import { useSession } from '@/lib/session'
import { useAccountActions } from './account'
import { SECTIONS, SETTINGS, TOOLS } from './nav'
import { VersionLine } from './version'

/** Phone "More" tab: the sections that are not in the tab bar, then the account. */
export default function MorePage() {
  const { can, session } = useSession()
  const account = useAccountActions()
  const rest = [...SECTIONS.filter((s) => !['/', '/money', '/sales'].includes(s.to)), TOOLS, SETTINGS].filter((s) => can(...s.perm))
  return (
    <>
      <PageHeader title="More" />
      {rest.length > 0 && (
        <Section>
          <Group>
            {rest.map((s) => (
              <ListRow key={s.to} to={s.to} leading={<s.icon size={22} />} title={s.label} chevron />
            ))}
          </Group>
        </Section>
      )}
      <Section title={session?.user?.fullName || session?.user?.username}>
        <Group>
          {account.items.map((item) => (
            <ListRow key={item.label} href={item.href} onClick={item.run && (() => void item.run?.())} leading={<item.icon size={22} />} title={item.label} />
          ))}
        </Group>
      </Section>
      <VersionLine className="-mt-2 flex min-h-11 items-center justify-center" />
      {account.dialog}
    </>
  )
}
