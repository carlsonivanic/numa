import { queryOptions, useQuery } from '@tanstack/react-query'
import { api, setCsrf } from './api'
import type { Session } from './types'

export const sessionQuery = queryOptions({
  queryKey: ['session'],
  queryFn: async () => {
    const session = await api<Session>('/api/numa/session')
    setCsrf(session.csrf)
    return session
  },
  staleTime: 5 * 60_000,
})

/** The session and `can('INVOICE_CREATE')`. Hide what the user cannot do. */
export function useSession() {
  const query = useQuery(sessionQuery)
  const permissions = query.data?.permissions ?? []
  return {
    ...query,
    session: query.data,
    can: (...any: string[]) => any.length === 0 || any.some((p) => permissions.includes(p)),
  }
}
