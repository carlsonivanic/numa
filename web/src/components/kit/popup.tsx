import type { ReactElement, ReactNode } from 'react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn, useIsMobile } from '@/lib/utils'
import { BottomSheet } from './sheets'

/** Popover from the trigger on desktop, bottom sheet on phones. */
export function Popup({
  open,
  onOpenChange,
  trigger,
  title,
  tall,
  className,
  align,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  trigger: ReactElement
  title: string
  tall?: boolean
  className?: string
  align?: 'start' | 'end' | 'center'
  children: ReactNode
}) {
  const mobile = useIsMobile()
  if (mobile) {
    return (
      <BottomSheet open={open} onOpenChange={onOpenChange} trigger={trigger} title={title} tall={tall}>
        {children}
      </BottomSheet>
    )
  }
  return (
    // modal: lets the list inside scroll when the popup sits in a dialog.
    <Popover open={open} onOpenChange={onOpenChange} modal>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align={align} aria-label={title} className={cn('w-72', className)}>
        {children}
      </PopoverContent>
    </Popover>
  )
}
