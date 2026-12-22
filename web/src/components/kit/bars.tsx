import type { AgeBuckets } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Money } from './money'

export type AgeKey = keyof AgeBuckets
const AGES: { key: AgeKey; label: string; color: string }[] = [
  { key: 'current', label: 'Not due', color: 'bg-chart-in' },
  { key: 'd1_30', label: '1 to 30 days late', color: 'bg-age-1' },
  { key: 'd31_60', label: '31 to 60 days late', color: 'bg-age-2' },
  { key: 'd61_90', label: '61 to 90 days late', color: 'bg-age-3' },
  { key: 'over90', label: 'More than 90 days late', color: 'bg-age-4' },
]

const rowStyle = 'flex min-h-11 w-full items-center gap-3 rounded-sm px-2 text-left md:min-h-9'

/** How old the open money is: one stacked bar and a row per age. Click a row to filter. */
export function AgeBar({ buckets, selected, onSelect }: { buckets: AgeBuckets; selected?: AgeKey | null; onSelect?: (key: AgeKey | null) => void }) {
  const total = AGES.reduce((sum, a) => sum + Math.max(0, buckets[a.key]), 0)
  return (
    <div>
      <div aria-hidden="true" className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-subtle">
        {total > 0 &&
          AGES.filter((a) => buckets[a.key] > 0).map((a) => (
            <span key={a.key} className={cn(a.color, 'min-w-1', selected && selected !== a.key && 'opacity-30')} style={{ flexGrow: buckets[a.key] }} />
          ))}
      </div>
      <ul className="mt-2 -mx-2">
        {AGES.map((a) => (
          <li key={a.key}>
            <button
              type="button"
              disabled={!onSelect || buckets[a.key] === 0}
              aria-pressed={onSelect ? selected === a.key : undefined}
              onClick={() => onSelect?.(selected === a.key ? null : a.key)}
              className={cn(rowStyle, 'press-row', selected === a.key && 'bg-primary-soft')}
            >
              <span aria-hidden="true" className={cn('size-2.5 shrink-0 rounded-[3px]', a.color)} />
              <span className="min-w-0 flex-1 truncate">{a.label}</span>
              <Money value={buckets[a.key]} muted={buckets[a.key] === 0} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** What makes up an amount: ranked horizontal bars, biggest first. Click a row to filter. */
export function BreakdownBars({
  items,
  selectedId,
  onSelect,
  limit = 8,
}: {
  items: { id: string; label: string; amount: number; count?: number }[]
  selectedId?: string | null
  onSelect?: (id: string | null) => void
  limit?: number
}) {
  const sorted = [...items].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))
  const rest = sorted.slice(limit)
  const max = Math.abs(sorted[0]?.amount ?? 0) || 1
  return (
    <ul className="-mx-2">
      {sorted.slice(0, limit).map((item) => (
        <li key={item.id}>
          <button
            type="button"
            disabled={!onSelect}
            aria-pressed={onSelect ? selectedId === item.id : undefined}
            onClick={() => onSelect?.(selectedId === item.id ? null : item.id)}
            className={cn('press-row block min-h-11 w-full rounded-sm px-2 py-1.5 text-left', selectedId === item.id && 'bg-primary-soft')}
          >
            <span className="flex items-baseline justify-between gap-3">
              <span className="truncate">{item.label}</span>
              <Money value={item.amount} />
            </span>
            <span aria-hidden="true" className="mt-1 block h-1 rounded-full bg-primary" style={{ width: `${Math.max(1, (Math.abs(item.amount) / max) * 100)}%` }} />
          </button>
        </li>
      ))}
      {rest.length > 0 && (
        <li className="flex justify-between gap-3 px-2 py-2 text-muted">
          <span>{rest.length} more</span>
          <Money value={rest.reduce((sum, i) => sum + i.amount, 0)} />
        </li>
      )}
    </ul>
  )
}

/** A tiny trend line without axes. `label` describes it for screen readers. */
export function Sparkline({ values, label, className }: { values: number[]; label: string; className?: string }) {
  if (values.length < 2) return null
  const min = Math.min(...values)
  const span = Math.max(...values) - min || 1
  const points = values.map((v, i) => `${(i / (values.length - 1)) * 100},${22 - ((v - min) / span) * 20}`).join(' ')
  return (
    <svg viewBox="0 0 100 24" preserveAspectRatio="none" role="img" aria-label={label} className={cn('h-6 w-20 text-primary', className)}>
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
