import { Compass } from '@phosphor-icons/react'
import { useEffect } from 'react'
import { isRouteErrorResponse, Link, useRouteError } from 'react-router'
import { EmptyState, ErrorState } from '@/components/kit/feedback'
import { Button } from '@/components/ui/button'

export function NotFound() {
  useEffect(() => {
    document.title = 'Page not found · Numa'
  }, [])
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
