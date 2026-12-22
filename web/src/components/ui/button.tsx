import { cva, type VariantProps } from 'class-variance-authority'
import { Slot } from 'radix-ui'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export const buttonStyles = cva(
  'press inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md font-semibold whitespace-nowrap select-none disabled:opacity-45 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-white [@media(hover:hover)]:enabled:hover:bg-primary-hover',
        secondary: 'bg-surface text-ink shadow-[inset_0_0_0_1px_var(--color-line)] [@media(hover:hover)]:hover:bg-subtle',
        soft: 'bg-primary-soft text-primary',
        ghost: 'text-ink [@media(hover:hover)]:hover:bg-subtle',
        link: 'text-primary',
        destructive: 'bg-bad text-white',
      },
      size: {
        sm: 'h-8 px-3 text-caption',
        md: 'h-10 px-4 text-body max-md:h-11',
        lg: 'h-11 px-5 text-body',
        icon: 'size-10 max-md:size-11',
        'icon-sm': 'size-8',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
)

export type ButtonProps = ComponentProps<'button'> & VariantProps<typeof buttonStyles> & { asChild?: boolean }

export function Button({ className, variant, size, asChild, type, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : 'button'
  return <Comp type={asChild ? undefined : (type ?? 'button')} className={cn(buttonStyles({ variant, size }), className)} {...props} />
}
