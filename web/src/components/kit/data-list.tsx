import { useInfiniteQuery } from '@tanstack/react-query'
import { type KeyboardEvent, type ReactNode, useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import type { Page } from '@/lib/types'
import { cn, useIsMobile } from '@/lib/utils'
import { ErrorState, SkeletonRows } from './feedback'
import { Group, ListRow } from './page'

export interface Column<T> {
  key: string
  header: string
  cell: (row: T) => ReactNode
  align?: 'right'
  /** Desktop width/other classes. */
  className?: string
  /** Where it goes in the phone row. Without a slot the column is desktop only. */
  slot?: 'title' | 'subtitle' | 'value' | 'meta'
}

/** Feeds a DataList from a `{items,page,size,total}` endpoint: `<DataList {...usePagedList(key, url)} />`. */
export function usePagedList<T>(queryKey: readonly unknown[], url: string, size = 30) {
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) =>
      api<Page<T>>(`${url}${url.includes('?') ? '&' : '?'}page=${pageParam}&size=${size}`, { signal }),
    initialPageParam: 0,
    getNextPageParam: (last) => ((last.page + 1) * last.size < last.total ? last.page + 1 : undefined),
  })
  return {
    rows: query.data?.pages.flatMap((p) => p.items) ?? [],
    loading: query.isPending,
    error: query.isError ? query.error.message : null,
    onRetry: () => void query.refetch(),
    hasMore: query.hasNextPage,
    loadingMore: query.isFetchingNextPage,
    onLoadMore: () => void query.fetchNextPage(),
  }
}

function moveFocus(e: KeyboardEvent<HTMLElement>) {
  const rows = [...(e.currentTarget.closest('[data-list]')?.querySelectorAll<HTMLElement>('[data-row]') ?? [])]
  const at = rows.indexOf(e.currentTarget)
  const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: rows.length - 1 }[e.key]
  if (to === undefined) return false
  e.preventDefault()
  rows[to]?.focus()
  return true
}

/** One column definition: a table with a sticky header on desktop, rows on phones. Arrows and Enter work. */
export function DataList<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  selectedKey,
  loading,
  error,
  onRetry,
  empty,
  hasMore,
  loadingMore,
  onLoadMore,
  label,
}: {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string
  onRowClick?: (row: T) => void
  selectedKey?: string | null
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  /** Shown when there are no rows: an EmptyState. */
  empty: ReactNode
  hasMore?: boolean
  loadingMore?: boolean
  onLoadMore?: () => void
  label: string
}) {
  const mobile = useIsMobile()
  const more = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!hasMore || loadingMore || error || !more.current) return
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && onLoadMore?.(), { rootMargin: '200px' })
    observer.observe(more.current)
    return () => observer.disconnect()
  }, [hasMore, loadingMore, error, onLoadMore])

  if (loading)
    return (
      <Group>
        <SkeletonRows rows={6} />
      </Group>
    )
  if (error && rows.length === 0)
    return (
      <Group>
        <ErrorState message={error} onRetry={onRetry} />
      </Group>
    )
  if (rows.length === 0) return <Group>{empty}</Group>

  const tabStop = rows.some((r) => rowKey(r) === selectedKey) ? selectedKey : rowKey(rows[0])
  // Secondary columns give way while the side panel is open, so names stay readable.
  const tight = (c: Column<T>) => c.slot === 'subtitle' && '[html[data-panel]_&]:max-2xl:hidden'
  const slot = (row: T, name: Column<T>['slot']) => columns.find((c) => c.slot === name)?.cell(row)

  return (
    <div data-list>
      <Group>
        {mobile ? (
          <div aria-label={label} role="group">
            {rows.map((row) => (
              <ListRow
                key={rowKey(row)}
                data-row
                title={slot(row, 'title')}
                subtitle={slot(row, 'subtitle')}
                value={slot(row, 'value')}
                meta={slot(row, 'meta')}
                selected={selectedKey === rowKey(row)}
                onClick={onRowClick && (() => onRowClick(row))}
              />
            ))}
          </div>
        ) : (
          <table aria-label={label} className="w-full border-separate border-spacing-0 text-left">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th
                    key={c.key}
                    scope="col"
                    className={cn(
                      'sticky top-14 z-10 h-10 border-b border-line bg-surface px-4 text-caption font-medium whitespace-nowrap text-muted first:rounded-tl-lg last:rounded-tr-lg',
                      c.align === 'right' && 'text-right',
                      tight(c),
                      c.className,
                    )}
                  >
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const key = rowKey(row)
                return (
                  <tr
                    key={key}
                    data-row={onRowClick ? true : undefined}
                    tabIndex={onRowClick ? (key === tabStop ? 0 : -1) : undefined}
                    aria-selected={selectedKey === key || undefined}
                    onClick={onRowClick && (() => onRowClick(row))}
                    onKeyDown={(e) => {
                      if (!onRowClick || moveFocus(e)) return
                      if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault()
                        onRowClick(row)
                      }
                    }}
                    className={cn(
                      'group/row -outline-offset-2',
                      onRowClick && 'cursor-pointer [@media(hover:hover)]:hover:bg-background',
                      selectedKey === key && 'bg-primary-soft [@media(hover:hover)]:hover:bg-primary-soft',
                    )}
                  >
                    {columns.map((c) => (
                      <td
                        key={c.key}
                        className={cn(
                          'h-12 border-b border-line px-4 py-2 whitespace-nowrap group-last/row:border-b-0 group-last/row:first:rounded-bl-lg group-last/row:last:rounded-br-lg',
                          c.align === 'right' && 'num text-right',
                          // The title column takes the spare width and truncates, so numbers never wrap.
                          c.slot === 'title' && 'w-full max-w-0 truncate',
                          tight(c),
                          c.className,
                        )}
                      >
                        {c.cell(row)}
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Group>
      {error && <ErrorState message={error} onRetry={onRetry} />}
      {hasMore && (
        <div ref={more} className="flex justify-center py-3">
          <Button variant="ghost" disabled={loadingMore} onClick={onLoadMore}>
            {loadingMore ? 'Loading…' : 'Show more'}
          </Button>
        </div>
      )}
    </div>
  )
}
