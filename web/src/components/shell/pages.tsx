import { Compass } from '@phosphor-icons/react'
import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { EmptyState, ErrorState } from '@/components/kit/feedback'
import { Group, ListRow, PageHeader, Section } from '@/components/kit/page'
import { Button } from '@/components/ui/button'
import { useSession } from '@/lib/session'
import { useAccountActions } from './account'
import { SECTIONS, SETTINGS } from './nav'

export function NotFound() {
  return (
    <EmptyState
      icon={Compass}
      title="This page does not exist"
      body="The link is old or has a mistake."
      action={
        <Button asChild>
          <Link to="/">Go to Home</Link>
        </Button>
      }
      className="min-h-[60dvh] justify-center"
    />
  )
}

export function RouteError() {
  const error = useRouteError()
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />
  console.error(error)
  return (
    <div className="flex min-h-[60dvh] items-center justify-center">
      <ErrorState title="This page stopped working" message="Reload the page. If it happens again, tell your administrator." onRetry={() => location.reload()} />
    </div>
  )
}

/** Phone "More" tab: the sections that are not in the tab bar, then the account. */
export function MorePage() {
  const { can, session } = useSession()
  const account = useAccountActions()
  const rest = [...SECTIONS.filter((s) => !['/', '/money', '/sales'].includes(s.to)), SETTINGS].filter((s) => can(...s.perm))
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
      {account.dialog}
    </>
  )
}
