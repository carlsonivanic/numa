import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ClockCounterClockwise, MagnifyingGlass, SignOut } from '@phosphor-icons/react'
import { Command } from 'cmdk'
import { Dialog } from 'radix-ui'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { CATALOG } from '@/features/search/catalog'
import { rank } from '@/features/search/match'
import { rememberTool } from '@/features/preferences/tools-data'
import { forgetSearches, recentSearches, rememberSearch, searchProvider, type SearchHit } from '@/features/search/provider'
import { useSession } from '@/lib/session'
import { useAccountActions } from './account'
import { NEW_ACTIONS, SECTIONS, SETTINGS, TOOLS } from './nav'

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
    queryFn: () => searchProvider(query.trim(), can),
    enabled: open && query.trim().length > 1,
    // The old hits stay while the next letter loads.
    placeholderData: keepPreviousData,
  })
  const [recent, setRecent] = useState(recentSearches)
  const change = (next: boolean) => {
    if (!next) setQuery('')
    else setRecent(recentSearches())
    onOpenChange(next)
  }
  const go = (hit: Pick<SearchHit, 'to' | 'href'>) => {
    rememberSearch(query)
    setRecent(recentSearches())
    change(false)
    if (hit.href) rememberTool(hit.href)
    if (hit.href) location.assign(hit.href)
    else if (hit.to) void navigate(hit.to)
  }
  const typed = query.trim()
  const pages = [...SECTIONS, TOOLS, SETTINGS].filter((s) => can(...s.perm))
  const actions = NEW_ACTIONS.filter((a) => can(...a.perm))
  const signOut = {
    id: 'sign-out', title: 'Sign out', words: 'logout, log out, keluar, keluar akun', place: 'Account', icon: SignOut, perm: [], to: undefined, href: undefined,
    run: useAccountActions().items.find((i) => i.label === 'Sign out')?.run,
  }
  const places = typed ? rank(typed, [...CATALOG, signOut].filter((d) => can(...d.perm))) : []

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
              {results.isError ? (
                <p role="alert" className="px-3 py-3 text-caption text-bad">
                  {results.error.message}
                </p>
              ) : results.isFetching && !results.data ? (
                <Command.Loading className="px-3 py-3 text-muted">Searching…</Command.Loading>
              ) : (
                <Command.Empty className="px-3 py-6 text-center text-muted">No match. Try another word, in English or Indonesian.</Command.Empty>
              )}
              {!query && recent.length > 0 && (
                <Command.Group heading="Recent searches" className={heading}>
                  {recent.map((text) => (
                    <Command.Item key={text} value={`recent-${text}`} onSelect={() => setQuery(text)} className={item}>
                      <ClockCounterClockwise size={18} />
                      <span className="truncate">{text}</span>
                    </Command.Item>
                  ))}
                  <Command.Item
                    value="clear-recent"
                    onSelect={() => {
                      forgetSearches()
                      setRecent([])
                    }}
                    className={`${item} text-primary`}
                  >
                    Clear recent searches
                  </Command.Item>
                </Command.Group>
              )}
              {places.length > 0 && (
                <Command.Group heading="Go to or create" className={heading}>
                  {places.map((d) => (
                    <Command.Item
                      key={d.id}
                      value={d.id}
                      onSelect={() => {
                        if (d === signOut) void signOut.run?.()
                        else go(d)
                      }}
                      className={item}
                    >
                      <d.icon size={18} className="shrink-0" />
                      <span className="min-w-0 flex-1 truncate">{d.title}</span>
                      <span className="shrink-0 text-caption text-muted">{d.place}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {typed.length > 1 &&
                results.data?.map((found) => (
                  <Command.Group key={found.title} heading={found.title} className={heading}>
                    {found.hits.map((hit) => (
                      <Command.Item key={hit.id} value={hit.id} onSelect={() => go(hit)} className={item}>
                        <span className="min-w-0 flex-1 truncate">{hit.title}</span>
                        <span className="max-w-[45%] shrink-0 truncate text-caption text-muted">{hit.subtitle}</span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                ))}
              {!typed && pages.length > 0 && (
                <Command.Group heading="Go to" className={heading}>
                  {pages.map((s) => (
                    <Command.Item key={s.to} value={s.to} onSelect={() => go(s)} className={item}>
                      <s.icon size={18} />
                      {s.label}
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              {!typed && actions.length > 0 && (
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
