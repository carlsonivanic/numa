import { RadioGroup } from 'radix-ui'
import { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router'
import { cn } from '@/lib/utils'

export type TabItem = { label: string; end?: boolean } & ({ to: string; value?: never } | { value: string; to?: never })

/** Underlined text tabs. Give items `to` (route tabs) or `value` with `value`/`onChange`. */
export function UnderTabs({
  items,
  value,
  onChange,
  label,
  className,
}: {
  items: TabItem[]
  value?: string
  onChange?: (value: string) => void
  label: string
  className?: string
}) {
  const ref = useRef<HTMLElement>(null)
  const { pathname } = useLocation()
  useEffect(() => {
    // Scroll the tab strip only: scrollIntoView would also move the page.
    const nav = ref.current
    const active = nav?.querySelector<HTMLElement>('[aria-current]')
    if (!nav || !active) return
    const left = active.offsetLeft - nav.offsetLeft
    if (left < nav.scrollLeft) nav.scrollLeft = left
    else if (left + active.offsetWidth > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = left + active.offsetWidth - nav.clientWidth
  }, [pathname, value])

  // Fade the right edge while more tabs are off screen.
  const [more, setMore] = useState(false)
  const measure = () => {
    const nav = ref.current
    if (nav) setMore(nav.scrollWidth - nav.clientWidth - nav.scrollLeft > 4)
  }
  useEffect(() => {
    const observer = new ResizeObserver(measure)
    if (ref.current) observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  const style = (active: boolean) =>
    cn(
      'relative flex h-10 shrink-0 items-center text-body font-medium whitespace-nowrap -outline-offset-2',
      active
        ? "text-ink after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-primary after:content-['']"
        : 'text-muted [@media(hover:hover)]:hover:text-ink',
    )
  return (
    <nav
      ref={ref}
      onScroll={measure}
      aria-label={label}
      className={cn(
        'no-scrollbar flex gap-5 overflow-x-auto border-b border-line',
        more && '[mask-image:linear-gradient(to_right,black_calc(100%-3rem),transparent)]',
        className,
      )}
    >
      {items.map((item) =>
        item.to !== undefined ? (
          <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => style(isActive)}>
            {item.label}
          </NavLink>
        ) : (
          <button
            key={item.value}
            type="button"
            aria-current={item.value === value || undefined}
            onClick={() => onChange?.(item.value)}
            className={style(item.value === value)}
          >
            {item.label}
          </button>
        ),
      )}
    </nav>
  )
}

/** Segmented control for 2 to 5 short choices. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: { value: T; label: string }[]
  value: T | null
  onChange: (value: T) => void
  label: string
  className?: string
}) {
  const index = options.findIndex((o) => o.value === value)
  return (
    <RadioGroup.Root
      value={value ?? ''}
      onValueChange={(v) => onChange(v as T)}
      aria-label={label}
      orientation="horizontal"
      className={cn('relative grid h-9 auto-cols-fr grid-flow-col rounded-md bg-subtle p-0.5 max-md:h-10', className)}
    >
      {index >= 0 && (
        <span
          aria-hidden="true"
          className="absolute inset-y-0.5 left-0.5 rounded-[8px] bg-surface shadow-raised transition-transform duration-200 ease-out"
          style={{ width: `calc((100% - 4px) / ${options.length})`, transform: `translateX(${index * 100}%)` }}
        />
      )}
      {options.map((o) => (
        <RadioGroup.Item
          key={o.value}
          value={o.value}
          className="relative z-10 min-w-11 rounded-[8px] px-3 text-caption font-semibold whitespace-nowrap text-muted aria-checked:text-ink"
        >
          {o.label}
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  )
}
