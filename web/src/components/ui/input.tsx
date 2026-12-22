import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** Look of every text field and field-shaped trigger. Errors: set aria-invalid. */
export const fieldStyles =
  'h-11 w-full min-w-0 rounded-md bg-surface px-3 text-input text-ink shadow-[inset_0_0_0_1px_var(--color-line)] outline-none md:h-10 md:text-body ' +
  'focus-visible:shadow-[inset_0_0_0_2px_var(--color-primary)] focus-visible:outline-none aria-invalid:shadow-[inset_0_0_0_2px_var(--color-bad)] disabled:bg-subtle disabled:text-muted'

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(fieldStyles, 'md:text-body', className)} {...props} />
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(fieldStyles, 'h-auto min-h-20 py-2.5 md:h-auto', className)} {...props} />
}
