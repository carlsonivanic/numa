import { Info, WarningCircle } from '@phosphor-icons/react'
import { type ComponentType, type ReactNode, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

const TONES = { good: 'bg-good', warn: 'bg-warn', bad: 'bg-bad', neutral: 'bg-muted', primary: 'bg-primary' }
export type Tone = keyof typeof TONES

/** Status = dot + word. */
export function StatusDot({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-caption whitespace-nowrap', className)}>
      <span aria-hidden="true" className={cn('size-2 rounded-full', TONES[tone])} />
      {children}
    </span>
  )
}

/** A plain word with the accounting word behind an info button. */
export function Term({ children, accounting, note }: { children: ReactNode; accounting: string; note?: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      {children}
      <Popover>
        <PopoverTrigger
          aria-label={`What accountants call this`}
          className="relative inline-flex rounded-full text-muted after:absolute after:-inset-3"
          onClick={(e) => e.stopPropagation()}
        >
          <Info size={15} />
        </PopoverTrigger>
        <PopoverContent align="center" className="max-w-64 text-caption font-normal text-ink">
          Accountants call this <strong className="font-semibold">{accounting}</strong>.{note && ` ${note}`}
        </PopoverContent>
      </Popover>
    </span>
  )
}

/** Nothing here yet: what this place is for and one action. */
export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
  className,
}: {
  icon?: ComponentType<{ size?: number; className?: string }>
  title: string
  body?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-12 text-center', className)}>
      {Icon && <Icon size={28} className="mb-3 text-muted" />}
      <p className="text-section">{title}</p>
      {body && <p className="mt-1 max-w-80 text-body text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

/** A load failed. Says what happened and offers a retry. */
export function ErrorState({
  title = 'Numa could not load this',
  message,
  onRetry,
  className,
}: {
  title?: string
  message?: string
  onRetry?: () => void
  className?: string
}) {
  return (
    <div role="alert">
      <EmptyState
        className={className}
        icon={WarningCircle}
        title={title}
        body={message}
        action={
          onRetry && (
            <Button variant="secondary" onClick={onRetry}>
              Try again
            </Button>
          )
        }
      />
    </div>
  )
}

/** Loading rows, shaped like ListRow. */
export function SkeletonRows({ rows = 5, leading }: { rows?: number; leading?: boolean }) {
  const [widths] = useState(() => Array.from({ length: rows }, (_, i) => 36 + ((i * 17) % 30)))
  return (
    <div role="status" aria-label="Loading">
      {widths.map((width, i) => (
        <div key={i} className="flex h-15 items-center gap-3 px-4">
          {leading && <div className="skeleton size-8 shrink-0" />}
          <div className="min-w-0 flex-1 space-y-2">
            <div className="skeleton h-3.5" style={{ width: `${width}%` }} />
            <div className="skeleton h-3 w-1/4" />
          </div>
          <div className="skeleton h-3.5 w-20" />
        </div>
      ))}
    </div>
  )
}

/** Loading hero amount + chart. */
export function SkeletonChart({ height = 220 }: { height?: number }) {
  return (
    <div role="status" aria-label="Loading" className="p-4">
      <div className="skeleton h-3.5 w-24" />
      <div className="skeleton mt-2 h-8 w-48" />
      <div className="skeleton mt-4" style={{ height }} />
    </div>
  )
}
