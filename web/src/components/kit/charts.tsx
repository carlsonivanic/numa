import { ChartLine } from '@phosphor-icons/react'
import { type ReactNode, useState } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatDate, formatDay, formatMonth, formatRp, formatShort, type Range } from '@/lib/format'
import { useMedia } from '@/lib/utils'
import { EmptyState, SkeletonChart } from './feedback'
import { DateRange } from './fields'
import { Money } from './money'

// Imported from '@/components/kit/charts' (not the kit index) so recharts stays in its own chunk.

const axis = { tickLine: false, axisLine: false, tick: { fill: 'var(--color-muted)', fontSize: 12 } } as const

/** The point under the mouse or finger. */
function useHover(length: number) {
  const [index, setIndex] = useState<number | null>(null)
  const move = (state: { activeTooltipIndex?: unknown }) => {
    const i = Number(state.activeTooltipIndex ?? NaN)
    setIndex(Number.isInteger(i) && i >= 0 && i < length ? i : null)
  }
  const leave = () => setIndex(null)
  return { index: index !== null && index < length ? index : null, chartProps: { onMouseMove: move, onTouchStart: move, onTouchMove: move, onMouseLeave: leave, onTouchEnd: leave } }
}

/** The line draws once, on the first load. */
function useDrawOnce() {
  const reduced = useMedia('(prefers-reduced-motion: reduce)')
  const [drawn, setDrawn] = useState(false)
  return { isAnimationActive: !drawn && !reduced, animationDuration: 600, onAnimationEnd: () => setDrawn(true) }
}

function Plot({ height, children }: { height: number; children: ReactNode }) {
  return (
    <div aria-hidden="true" className="touch-pan-y select-none [&_*:focus]:outline-none" style={{ height }}>
      {children}
    </div>
  )
}

/** Balance over time. The header shows the value under the pointer; a click returns that point. */
export function BalanceArea({
  title,
  data,
  range,
  onRangeChange,
  onPointClick,
  loading,
  height = 220,
}: {
  title: ReactNode
  data: { date: string; balance: number }[]
  range?: Range
  onRangeChange?: (range: Range) => void
  onPointClick?: (point: { date: string; balance: number }) => void
  loading?: boolean
  height?: number
}) {
  const hover = useHover(data.length)
  const draw = useDrawOnce()
  if (loading) return <SkeletonChart height={height} />
  const first = data[0]
  const last = data.at(-1)
  const point = hover.index === null ? last : data[hover.index]
  const change = first && point ? point.balance - first.balance : 0
  return (
    <figure>
      <figcaption>
        <div className="text-caption font-medium text-muted">{title}</div>
        <Money value={point?.balance ?? 0} size="hero" />
        <p className="num min-h-5 text-caption text-muted">
          {hover.index !== null && point
            ? formatDate(point.date)
            : first && `${change < 0 ? 'Down' : 'Up'} ${formatRp(Math.abs(change))} since ${formatDate(first.date)}`}
        </p>
      </figcaption>
      {first && last ? (
        <>
          <p className="sr-only">
            {formatRp(first.balance)} on {formatDate(first.date)}, {formatRp(last.balance)} on {formatDate(last.date)}.
          </p>
          <Plot height={height}>
            <ResponsiveContainer>
              <AreaChart
                data={data}
                margin={{ top: 8, right: 4, bottom: 0, left: 0 }}
                accessibilityLayer={false}
                {...hover.chartProps}
                onClick={(state) => {
                  const clicked = data[Number(state.activeTooltipIndex ?? NaN)]
                  if (clicked) onPointClick?.(clicked)
                }}
                style={{ cursor: onPointClick ? 'pointer' : undefined }}
              >
                <CartesianGrid vertical={false} stroke="var(--color-line)" />
                <XAxis dataKey="date" {...axis} tickFormatter={formatDay} minTickGap={48} tickMargin={6} />
                <YAxis {...axis} width={48} tickFormatter={formatShort} tickCount={5} domain={['auto', 'auto']} />
                <Tooltip content={() => null} cursor={{ stroke: 'var(--color-muted)', strokeWidth: 1 }} />
                <Area
                  dataKey="balance"
                  type="monotone"
                  stroke="var(--color-primary)"
                  strokeWidth={2}
                  fill="var(--color-primary)"
                  fillOpacity={0.08}
                  activeDot={{ r: 5, stroke: 'var(--color-surface)', strokeWidth: 2 }}
                  dot={false}
                  {...draw}
                />
              </AreaChart>
            </ResponsiveContainer>
          </Plot>
        </>
      ) : (
        <EmptyState icon={ChartLine} title="No entries in this period" className="py-8" />
      )}
      {range && onRangeChange && <DateRange value={range} onChange={onRangeChange} className="mt-3" />}
    </figure>
  )
}

/** Money in and out per month. Click a month to filter the list below it. */
export function InOutBars({
  data,
  selected,
  onSelect,
  loading,
  height = 200,
  names = { in: 'Money in', out: 'Money out' },
}: {
  /** What the two series are called. */
  names?: { in: string; out: string }
  data: { month: string; in: number; out: number }[]
  selected?: string | null
  onSelect?: (month: string | null) => void
  loading?: boolean
  height?: number
}) {
  const hover = useHover(data.length)
  const draw = useDrawOnce()
  if (loading) return <SkeletonChart height={height} />
  const shown = (hover.index === null ? data.find((d) => d.month === selected) : data[hover.index]) ?? data.at(-1)
  if (!shown) return <EmptyState icon={ChartLine} title="No money moved yet" />
  const opacity = (month: string) => (selected && selected !== month ? 0.35 : 1)
  return (
    <figure>
      <figcaption>
        <div className="text-caption font-medium text-muted">{formatMonth(shown.month, true)}</div>
        <div className="flex flex-wrap gap-x-6">
          {(['in', 'out'] as const).map((key) => (
            <div key={key}>
              <span className="flex items-center gap-1.5 text-caption text-muted">
                <span aria-hidden="true" className={`size-2.5 rounded-[3px] ${key === 'in' ? 'bg-chart-in' : 'bg-chart-out'}`} />
                {names[key]}
              </span>
              <Money value={shown[key]} size="stat" />
            </div>
          ))}
        </div>
      </figcaption>
      <ul className="sr-only">
        {data.map((d) => (
          <li key={d.month}>
            {formatMonth(d.month, true)}: {names.in} {formatRp(d.in)}, {names.out} {formatRp(d.out)}
          </li>
        ))}
      </ul>
      <Plot height={height}>
        <ResponsiveContainer>
          <BarChart
            data={data}
            barGap={2}
            barCategoryGap="22%"
            margin={{ top: 12, right: 4, bottom: 0, left: 0 }}
            accessibilityLayer={false}
            {...hover.chartProps}
            onClick={(state) => {
              const clicked = data[Number(state.activeTooltipIndex ?? NaN)]
              if (clicked) onSelect?.(selected === clicked.month ? null : clicked.month)
            }}
            style={{ cursor: onSelect ? 'pointer' : undefined }}
          >
            <CartesianGrid vertical={false} stroke="var(--color-line)" />
            <XAxis dataKey="month" {...axis} tickFormatter={(m: string) => formatMonth(m)} interval="preserveStartEnd" tickMargin={6} />
            <YAxis {...axis} width={48} tickFormatter={formatShort} tickCount={5} />
            <Tooltip content={() => null} cursor={{ fill: 'var(--color-subtle)' }} />
            {(['in', 'out'] as const).map((key) => (
              <Bar key={key} dataKey={key} fill={`var(--color-chart-${key})`} radius={[4, 4, 0, 0]} maxBarSize={14} {...draw}>
                {data.map((d) => (
                  <Cell key={d.month} fillOpacity={opacity(d.month)} />
                ))}
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      </Plot>
    </figure>
  )
}
