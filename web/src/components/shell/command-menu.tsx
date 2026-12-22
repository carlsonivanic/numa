import { useQuery } from '@tanstack/react-query'
import { MagnifyingGlass } from '@phosphor-icons/react'
import { Command } from 'cmdk'
import { Dialog } from 'radix-ui'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { searchProvider, type SearchHit } from '@/features/search/provider'
import { useSession } from '@/lib/session'
import { NEW_ACTIONS, SECTIONS, SETTINGS } from './nav'

const item =
  'flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 select-none data-[selected=true]:bg-primary-soft md:min-h-10 [&>svg]:text-muted'
const heading = '[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-caption [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted'

/** Cmd+K. No animation: it is used many times a day. */
export function CommandMenu({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [query, setQuery] = useState('')
  const navigate = useNavigate()
  const { can } = useSession()
  const results = useQuery({
    queryKey: ['search', query.trim()],
    queryFn: () => searchProvider(query.trim()),
    enabled: open && query.trim().length > 1,
  })
  const change = (next: boolean) => {
    if (!next) setQuery('')
    onOpenChange(next)
  }
  const go = (hit: Pick<SearchHit, 'to' | 'href'>) => {
    change(false)
    if (hit.href) location.assign(hit.href)
    else if (hit.to) void navigate(hit.to)
  }
  const matches = (label: string) => label.toLowerCase().includes(query.trim().toLowerCase())
  const pages = [...SECTIONS, SETTINGS].filter((s) => can(...s.perm) && matches(s.label))
  const actions = NEW_ACTIONS.filter((a) => can(...a.perm) && matches(`new ${a.label}`))

  return (
    <Dialog.Root open={open} onOpenChange={change}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-scrim" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-50 flex flex-col bg-surface pt-[env(safe-area-inset-top)] outline-none md:inset-x-0 md:top-[12vh] md:bottom-auto md:mx-auto md:max-h-[64vh] md:w-full md:max-w-[560px] md:rounded-xl md:pt-0 md:shadow-float"
        >
          <Dialog.Title className="sr-only">Search</Dialog.Title>
          <Command shouldFilter={false} label="Search" loop className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center gap-2 border-b border-line px-4">
              <MagnifyingGlass size={20} className="shrink-0 text-muted" />
              <Command.Input
                value={query}
                onValueChange={setQuery}
                placeholder="Search or create"
                enterKeyHint="go"
                className="h-13 min-w-0 flex-1 bg-transparent outline-none"
              />
              <Dialog.Close className="h-11 px-1 font-medium text-primary md:hidden">Cancel</Dialog.Close>
            </div>
            <Command.List className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
              <Command.Empty className="px-3 py-6 text-center text-muted">No match. Try a shorter word.</Command.Empty>
              {!!results.data?.length && (
                <Command.Group heading="Results" className={heading}>
                  {results.data.map((hit) => (
                    <Command.Item key={hit.id} value={hit.id} onSelect={() => go(hit)} className={item}>
                      <span className="min-w-0 flex-1 truncate">{hit.title}</span>
                      <span className="truncate text-caption text-muted">{hit.subtitle}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {pages.length > 0 && (
                <Command.Group heading="Go to" className={heading}>
                  {pages.map((s) => (
                    <Command.Item key={s.to} value={s.to} onSelect={() => go(s)} className={item}>
                      <s.icon size={18} />
                      {s.label}
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {actions.length > 0 && (
                <Command.Group heading="New" className={heading}>
                  {actions.map((a) => (
                    <Command.Item key={a.key} value={a.key} onSelect={() => go(a)} className={item}>
                      <a.icon size={18} />
                      {a.label}
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
            </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
