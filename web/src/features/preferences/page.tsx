import { Bank, Bell, Buildings, CalendarBlank, ListBullets, Tag, UsersThree, type Icon } from '@phosphor-icons/react'
import { type ComponentType } from 'react'
import { Navigate, useLocation } from 'react-router'
import { Group, ListRow, PageHeader, Section } from '@/components/kit'
import { useSession } from '@/lib/session'
import { useIsMobile } from '@/lib/utils'
import { Alerts } from './alerts'
import { Banks } from './banks'
import { Categories } from './categories'
import { Company } from './company'
import { Months } from './months'
import { Tags } from './tags'
import { Tools } from './tools'
import { Users } from './users'

const PAGES: { path: string; label: string; icon: Icon; perm: string[]; group: number; Page: ComponentType }[] = [
  { path: 'company', label: 'Company', icon: Buildings, perm: ['SETTINGS_VIEW'], group: 0, Page: Company },
  { path: 'bank-accounts', label: 'Bank accounts', icon: Bank, perm: ['SETTINGS_VIEW'], group: 0, Page: Banks },
  { path: 'categories', label: 'Categories', icon: ListBullets, perm: ['ACCOUNT_VIEW'], group: 1, Page: Categories },
  { path: 'months', label: 'Months', icon: CalendarBlank, perm: ['FISCAL_PERIOD_VIEW'], group: 1, Page: Months },
  { path: 'users', label: 'Users', icon: UsersThree, perm: ['USER_VIEW'], group: 2, Page: Users },
  { path: 'alerts', label: 'Alerts', icon: Bell, perm: ['ALERT_VIEW'], group: 2, Page: Alerts },
  { path: 'tags', label: 'Tags', icon: Tag, perm: ['TAG_VIEW'], group: 1, Page: Tags },
]

export default function PreferencesPage() {
  const { can } = useSession()
  const mobile = useIsMobile()
  const view = useLocation().pathname.split('/')[2]
  const allowed = PAGES.filter((p) => can(...p.perm))

  // Tools has its own place in the menu and its own title.
  if (view === 'tools') return <Tools />
  // People with no setting to change still have their tools.
  if (!allowed.length) return <Navigate to="/preferences/tools" replace />

  // Phones: a grouped list that pushes to each page.
  if (mobile && !view)
    return (
      <>
        <PageHeader title="Settings" back="/more" />
        {[0, 1, 2].map((group) => {
          const items = allowed.filter((p) => p.group === group)
          return (
            items.length > 0 && (
              <Section key={group}>
                <Group>
                  {items.map((p) => (
                    <ListRow key={p.path} to={`/preferences/${p.path}`} leading={<p.icon size={22} />} title={p.label} chevron />
                  ))}
                </Group>
              </Section>
            )
          )
        })}
      </>
    )

  const current = allowed.find((p) => p.path === view) ?? allowed[0]
  return (
    <>
      {mobile ? (
        <PageHeader title={current.label} back="/preferences" />
      ) : (
        <PageHeader
          title="Settings"
          tabs={allowed.map((p, i) => ({ to: i === 0 && !view ? '/preferences' : `/preferences/${p.path}`, label: p.label, end: true }))}
        />
      )}
      <current.Page />
    </>
  )
}
