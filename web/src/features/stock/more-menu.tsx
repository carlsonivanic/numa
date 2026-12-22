import { DotsThree } from '@phosphor-icons/react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

/** Quiet links to server pages. */
export function MoreMenu({ links }: { links: [label: string, href: string][] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="More">
          <DotsThree size={22} weight="bold" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {links.map(([label, href]) => (
          <DropdownMenuItem key={href} asChild>
            <a href={href}>{label}</a>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export const STOCK_LINKS: [string, string][] = [
  ['Recipes', '/inventory/bom'],
  ['Production', '/inventory/production'],
  ['Stock reports', '/inventory/reports'],
  ['Product categories', '/products/categories'],
  ['Equipment check', '/assets/verification'],
]
