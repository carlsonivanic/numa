import { DropdownMenu as M } from 'radix-ui'
import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export const DropdownMenu = M.Root
export const DropdownMenuTrigger = M.Trigger

export function DropdownMenuContent({ className, sideOffset = 6, ...props }: ComponentProps<typeof M.Content>) {
  return (
    <M.Portal>
      <M.Content
        sideOffset={sideOffset}
        collisionPadding={12}
        className={cn('pop z-50 min-w-48 rounded-lg bg-surface p-1.5 shadow-float', className)}
        {...props}
      />
    </M.Portal>
  )
}

export function DropdownMenuItem({ className, ...props }: ComponentProps<typeof M.Item>) {
  return (
    <M.Item
      className={cn(
        'flex h-9 cursor-pointer items-center gap-2.5 rounded-sm px-2.5 text-body outline-none select-none data-[highlighted]:bg-subtle [&_svg]:size-[18px] [&_svg]:text-muted',
        className,
      )}
      {...props}
    />
  )
}

export const DropdownMenuSeparator = () => <M.Separator className="mx-2.5 my-1.5 h-px bg-line" />
