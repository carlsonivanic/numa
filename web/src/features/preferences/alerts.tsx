import { useMutation, useQuery } from '@tanstack/react-query'
import { Bell } from '@phosphor-icons/react'
import { toast } from 'sonner'
import { EmptyState, ErrorState, Group, ListRow, Section, SkeletonRows, StatusDot } from '@/components/kit'
import { Button } from '@/components/ui/button'
import { useRefresh } from '@/features/sales/shared/data'
import { api } from '@/lib/api'
import { formatDate } from '@/lib/format'
import { useSession } from '@/lib/session'

interface Alert {
  id: string
  severity: 'INFO' | 'WARNING' | 'CRITICAL'
  message: string
  triggeredAt: string
}
const SEVERITY = { INFO: ['For your information', 'neutral'], WARNING: ['Warning', 'warn'], CRITICAL: ['Urgent', 'bad'] } as const

export function Alerts() {
  const { can } = useSession()
  const refresh = useRefresh()
  const query = useQuery({ queryKey: ['alerts'], queryFn: () => api<Alert[]>('/api/numa/alerts') })
  const seen = useMutation({
    mutationFn: (id: string) => api(`/api/numa/alerts/${id}/acknowledge`, { method: 'POST' }),
    onSuccess: () => refresh(),
    onError: (e) => toast.error(e.message),
  })
  return (
    <div className="max-w-2xl">
      <Section>
        <Group>
          {query.isError ? (
            <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
          ) : !query.data ? (
            <SkeletonRows rows={3} />
          ) : !query.data.length ? (
            <EmptyState icon={Bell} title="No open alerts" body="Numa tells you here when something needs a look." />
          ) : (
            <ul className="divide-y divide-line">
              {query.data.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="break-words">{a.message}</p>
                    <p className="flex gap-3 text-caption text-muted">
                      <StatusDot tone={SEVERITY[a.severity][1]}>{SEVERITY[a.severity][0]}</StatusDot>
                      {formatDate(a.triggeredAt)}
                    </p>
                  </div>
                  {can('ALERT_ACKNOWLEDGE') && (
                    <Button variant="secondary" size="sm" className="max-md:h-10" disabled={seen.isPending} onClick={() => seen.mutate(a.id)}>
                      Mark as seen
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Group>
        {!!query.data?.length && <p className="px-1 pt-2 text-caption text-muted">Alert texts are in Indonesian.</p>}
      </Section>
      <Section>
        <Group>
          <ListRow href="/alerts/config" title="Alert rules" subtitle="Choose what makes an alert. This page is in Indonesian." chevron />
          <ListRow href="/alerts/history" title="Old alerts" chevron />
        </Group>
      </Section>
    </div>
  )
}
