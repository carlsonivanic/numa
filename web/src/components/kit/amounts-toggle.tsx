import { Eye, EyeSlash } from '@phosphor-icons/react'
import { Button, type ButtonProps } from '@/components/ui/button'
import { setAmountsHidden, useAmountsHidden } from '@/lib/privacy'

/** The eye. It hides or shows every amount in the app, not only the one beside it. */
export function AmountsToggle({ iconSize = 18, ...props }: Omit<ButtonProps, 'children' | 'onClick'> & { iconSize?: number }) {
  const hidden = useAmountsHidden()
  const label = hidden ? 'Show amounts' : 'Hide amounts'
  const Icon = hidden ? EyeSlash : Eye
  return (
    <Button variant="ghost" size="icon-sm" aria-label={label} title={label} {...props} onClick={() => setAmountsHidden(!hidden)}>
      <Icon size={iconSize} />
    </Button>
  )
}
