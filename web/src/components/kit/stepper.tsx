import { Check } from '@phosphor-icons/react'
import { cn } from '@/lib/utils'

/** Where a document is, e.g. Quote, Accepted, Invoice, Paid. `current` = index of the step it is in now. */
export function Stepper({ steps, current, className }: { steps: string[]; current: number; className?: string }) {
  return (
    <ol className={cn('flex', className)}>
      {steps.map((step, i) => {
        const done = i < current
        const now = i === current
        return (
          <li key={step} aria-current={now ? 'step' : undefined} className="relative flex flex-1 flex-col items-center gap-1.5">
            {i > 0 && (
              <span aria-hidden="true" className={cn('absolute top-2.5 right-[calc(50%+14px)] left-[calc(-50%+14px)] h-0.5 rounded-full', i <= current ? 'bg-primary' : 'bg-line')} />
            )}
            <span
              aria-hidden="true"
              className={cn(
                'flex size-5.5 items-center justify-center rounded-full',
                done && 'bg-primary text-white',
                now && 'bg-primary-soft shadow-[inset_0_0_0_2px_var(--color-primary)]',
                !done && !now && 'shadow-[inset_0_0_0_2px_var(--color-line)]',
              )}
            >
              {done && <Check size={12} weight="bold" />}
              {now && <span className="size-2 rounded-full bg-primary" />}
            </span>
            <span className={cn('text-label whitespace-nowrap', now ? 'font-semibold text-ink' : 'text-muted')}>
              {step}
              {done && <span className="sr-only">, done</span>}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
