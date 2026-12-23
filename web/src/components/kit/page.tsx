import { CaretLeft, CaretRight, MagnifyingGlass } from '@phosphor-icons/react'
import { type ComponentProps, type KeyboardEventHandler, type ReactNode, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useShell } from '@/components/shell/context'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { AmountsToggle } from './amounts-toggle'
import { type TabItem, UnderTabs } from './tabs'

/**
 * Title of a page with its tabs and actions. On phones the large title scrolls away into a
 * compact bar; `back` adds a chevron (detail pages).
 */
export function PageHeader({ title, tabs, actions, back }: { title: string; tabs?: TabItem[]; actions?: ReactNode; back?: string }) {
  const { openSearch } = useShell()
  const large = useRef<HTMLDivElement>(null)
  const [collapsed, setCollapsed] = useState(false)
  useEffect(() => {
    document.title = `${title} · Numa`
    const observer = new IntersectionObserver(([entry]) => setCollapsed(!entry.isIntersecting), {
      rootMargin: '-48px 0px 0px 0px',
    })
    if (large.current) observer.observe(large.current)
    return () => observer.disconnect()
  }, [title])

  return (
    <>
      <div
        className={cn(
          'sticky top-0 z-20 -mx-4 border-b pt-[env(safe-area-inset-top)] md:hidden',
          collapsed ? 'border-line bg-background/85 backdrop-blur-xl backdrop-saturate-150' : 'border-transparent bg-background',
        )}
      >
        <div className="grid h-12 grid-cols-[1fr_auto_1fr] items-center gap-2 px-1.5">
          <div className="justify-self-start">
            {back && (
              <Button asChild variant="ghost" size="icon" aria-label="Back" className="text-primary">
                <Link to={back}>
                  <CaretLeft size={22} weight="bold" />
                </Link>
              </Button>
            )}
          </div>
          <p
            aria-hidden="true"
            className={cn('max-w-52 truncate text-section transition-opacity duration-150', !collapsed && 'opacity-0')}
          >
            {title}
          </p>
          <div className="flex items-center justify-self-end">
            <AmountsToggle size="icon" iconSize={22} className="text-primary" />
            <Button variant="ghost" size="icon" aria-label="Search" onClick={openSearch} className="text-primary">
              <MagnifyingGlass size={22} />
            </Button>
          </div>
        </div>
      </div>

      <header className="pb-4 md:pt-6">
        {back && (
          <Link to={back} className="mb-1 inline-flex items-center gap-0.5 text-caption font-medium text-primary max-md:hidden">
            <CaretLeft size={14} weight="bold" /> Back
          </Link>
        )}
        <div ref={large} className="flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h1 className="text-large md:text-title">{title}</h1>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
        {tabs && <UnderTabs items={tabs} label={`${title} sections`} className="mt-2" />}
      </header>
    </>
  )
}

/** "All reports", "All statements": back to the list from inside a tab. */
export function BackLink({ to, onClick, children }: { to?: string; onClick?: () => void; children: ReactNode }) {
  const body = (
    <>
      <CaretLeft size={16} weight="bold" /> {children}
    </>
  )
  return to ? (
    <Button variant="link" asChild className="mb-1 px-0 print:hidden">
      <Link to={to}>{body}</Link>
    </Button>
  ) : (
    <Button variant="link" className="mb-1 px-0" onClick={onClick}>
      {body}
    </Button>
  )
}

/** A titled block. Put a Group inside for the white surface. */
export function Section({ title, action, className, children }: { title?: ReactNode; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={cn('mb-6', className)}>
      {(title || action) && (
        <div className="flex min-h-8 items-center justify-between gap-3 px-1 pb-1">
          <h2 className="text-section">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

/** The inset white group. Never put a Group inside a Group. */
export function Group({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('group-surface', className)} {...props} />
}

/** One row in a Group or a panel: hairline above (inset to the text), optional link or click. */
export function ListRow({
  leading,
  title,
  subtitle,
  value,
  meta,
  chevron,
  to,
  href,
  onClick,
  selected,
  className,
  ...rest
}: {
  leading?: ReactNode
  title: ReactNode
  subtitle?: ReactNode
  value?: ReactNode
  meta?: ReactNode
  chevron?: boolean
  to?: string
  /** A server page: full page load. */
  href?: string
  onClick?: () => void
  selected?: boolean
  className?: string
  tabIndex?: number
  onKeyDown?: KeyboardEventHandler<HTMLElement>
  'data-row'?: boolean
}) {
  const interactive = to || href || onClick
  const classes = cn(
    'relative flex w-full min-h-13 items-center gap-3 px-4 py-2.5 text-left first:rounded-t-lg last:rounded-b-lg',
    "not-first:before:absolute not-first:before:top-0 not-first:before:right-0 not-first:before:h-px not-first:before:bg-line not-first:before:content-['']",
    leading ? 'not-first:before:left-15' : 'not-first:before:left-4',
    interactive && 'press-row cursor-pointer -outline-offset-2 [@media(hover:hover)]:hover:bg-background',
    selected && 'bg-primary-soft [@media(hover:hover)]:hover:bg-primary-soft',
    className,
  )
  const body = (
    <>
      {leading && <span className="flex w-8 shrink-0 justify-center text-muted">{leading}</span>}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-row">{title}</span>
        {subtitle && <span className="block truncate text-caption text-muted">{subtitle}</span>}
      </span>
      {(value || meta) && (
        <span className="flex shrink-0 flex-col items-end">
          {value && <span className="num text-row">{value}</span>}
          {meta && <span className="text-caption text-muted">{meta}</span>}
        </span>
      )}
      {chevron && <CaretRight size={14} weight="bold" className="shrink-0 text-muted/60" />}
    </>
  )
  if (to) {
    return (
      <Link to={to} className={classes} {...rest}>
        {body}
      </Link>
    )
  }
  if (href) {
    return (
      <a href={href} className={classes} {...rest}>
        {body}
      </a>
    )
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-current={selected || undefined} className={classes} {...rest}>
        {body}
      </button>
    )
  }
  return <div className={classes}>{body}</div>
}

/** Label and value pairs (panel details, company settings). */
export function KeyValue({ items, className }: { items: { label: ReactNode; value: ReactNode }[]; className?: string }) {
  return (
    <dl className={cn('divide-y divide-line', className)}>
      {items.map((item, i) => (
        <div key={i} className="flex min-h-10 items-baseline justify-between gap-4 py-2.5">
          <dt className="shrink-0 text-muted">{item.label}</dt>
          <dd className="num min-w-0 text-right break-words">{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}
