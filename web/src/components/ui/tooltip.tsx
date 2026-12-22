import { Tooltip as T } from 'radix-ui'
import type { ReactNode } from 'react'

export const TooltipProvider = T.Provider

export function Tooltip({ label, side = 'right', children }: { label: ReactNode; side?: 'right' | 'top' | 'bottom'; children: ReactNode }) {
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content side={side} sideOffset={8} className="z-50 rounded-sm bg-ink px-2 py-1 text-label text-white">
          {label}
        </T.Content>
      </T.Portal>
    </T.Root>
  )
}
