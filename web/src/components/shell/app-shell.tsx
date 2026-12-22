import { DotsThree, List, MagnifyingGlass, Plus, SidebarSimple, type Icon } from '@phosphor-icons/react'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Link, Navigate, Outlet, ScrollRestoration, useLocation, useMatches, useNavigate } from 'react-router'
import { Mark, Wordmark } from '@/components/brand'
import { EmptyState, ErrorState } from '@/components/kit/feedback'
import { BottomSheet } from '@/components/kit/sheets'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipProvider } from '@/components/ui/tooltip'
import { useSession } from '@/lib/session'
import { cn, useIsMobile } from '@/lib/utils'
import { useAccountActions } from './account'
import { ShellContext } from './context'
import { MY_PAY, NEW_ACTIONS, type NavItem, SECTIONS, SETTINGS, TOOLS } from './nav'
import { Splash } from './splash'
import { OfflineNotice } from './status'

// Loaded on the first Cmd+K.
const CommandMenu = lazy(() => import('./command-menu').then((m) => ({ default: m.CommandMenu })))

const isMac = /Mac|iPhone|iPad/.test(navigator.platform)

// Tools lives under /preferences but is its own place in the menu.
function SideLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const { pathname } = useLocation()
  const under = (to: string) => pathname === to || pathname.startsWith(`${to}/`)
  const isActive = item.to === '/' ? pathname === '/' : under(item.to) && !(item === SETTINGS && under(TOOLS.to))
  const link = (
    <Link
      to={item.to}
      aria-current={isActive ? 'page' : undefined}
      aria-label={collapsed ? item.label : undefined}
      className={cn(
        'flex h-9 items-center gap-2.5 rounded-md font-medium -outline-offset-2',
        collapsed ? 'justify-center' : 'px-2.5',
        isActive ? 'bg-primary-soft text-primary' : 'text-ink [@media(hover:hover)]:hover:bg-subtle',
      )}
    >
      <item.icon size={20} weight={isActive ? 'fill' : 'regular'} className={isActive ? '' : 'text-muted'} />
      {!collapsed && item.label}
    </Link>
  )
  return collapsed ? <Tooltip label={item.label}>{link}</Tooltip> : link
}

function Sidebar({ sections, settings }: { sections: NavItem[]; settings: boolean }) {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('numa-sidebar') === 'collapsed')
  const toggle = () => {
    localStorage.setItem('numa-sidebar', collapsed ? 'open' : 'collapsed')
    setCollapsed(!collapsed)
  }
  return (
    <aside className={cn('sticky top-0 flex h-dvh shrink-0 flex-col border-r border-line px-3 pb-3 max-md:hidden', collapsed ? 'w-16' : 'w-56')}>
      <Link to="/" aria-label="Numa home" className={cn('flex h-14 items-center rounded-md', collapsed ? 'justify-center' : 'px-2.5')}>
        {collapsed ? <Mark className="size-6" /> : <Wordmark className="h-[17px]" />}
      </Link>
      <nav aria-label="Main" className="flex flex-1 flex-col gap-0.5">
        {sections.map((item) => (
          <SideLink key={item.to} item={item} collapsed={collapsed} />
        ))}
        <div className="mt-auto flex flex-col gap-0.5">
          <SideLink item={TOOLS} collapsed={collapsed} />
          {settings && <SideLink item={SETTINGS} collapsed={collapsed} />}
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={collapsed ? 'Show menu labels' : 'Hide menu labels'}
            onClick={toggle}
            className={cn('text-muted', collapsed ? 'self-center' : 'self-start ml-1')}
          >
            <SidebarSimple size={18} />
          </Button>
        </div>
      </nav>
    </aside>
  )
}

function TopBar({ actions, onSearch }: { actions: typeof NEW_ACTIONS; onSearch: () => void }) {
  const { session } = useSession()
  const account = useAccountActions()
  const navigate = useNavigate()
  const name = session?.user?.fullName || session?.user?.username || ''
  return (
    <div className="sticky top-0 z-20 flex h-14 items-center gap-3 bg-background px-6 max-md:hidden">
      <button
        type="button"
        onClick={onSearch}
        className="press flex h-9 w-72 items-center gap-2 rounded-md bg-subtle pr-2 pl-3 text-muted"
      >
        <MagnifyingGlass size={16} />
        <span className="flex-1 text-left">Search</span>
        <kbd className="rounded-sm bg-surface px-1.5 font-sans text-label shadow-raised">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
      </button>
      <div className="ml-auto flex items-center gap-2">
        {actions.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" className="h-9">
                <Plus size={16} weight="bold" /> New
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {actions.map((a, i) => (
                <div key={a.key}>
                  {(a.key === 'quote' || a.key === 'customer') && i > 0 && <DropdownMenuSeparator />}
                  <DropdownMenuItem onSelect={() => void navigate(a.to)}>
                    <a.icon />
                    {a.label}
                  </DropdownMenuItem>
                </div>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Account: ${name}`}
            className="press flex size-9 items-center justify-center rounded-full bg-primary-soft font-semibold text-primary"
          >
            {name.charAt(0).toUpperCase()}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <div className="px-2.5 pt-1.5 pb-1">
              <p className="truncate font-semibold">{name}</p>
              <p className="truncate text-caption text-muted">{session?.company?.name}</p>
            </div>
            <DropdownMenuSeparator />
            {account.items.map((item) => (
              <DropdownMenuItem key={item.label} onSelect={() => (item.href ? location.assign(item.href) : void item.run?.())}>
                <item.icon />
                {item.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {account.dialog}
    </div>
  )
}

function Tab({ to, label, icon: IconFor, active }: { to: string; label: string; icon: Icon; active: boolean }) {
  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      className={cn('press flex h-13 flex-1 flex-col items-center justify-center gap-0.5 text-label font-medium select-none', active ? 'text-primary' : 'text-muted')}
    >
      <IconFor size={24} weight={active ? 'fill' : 'regular'} />
      {label}
    </Link>
  )
}

function TabBar({ sections, canCreate, onNew }: { sections: NavItem[]; canCreate: boolean; onNew: () => void }) {
  const { pathname } = useLocation()
  const under = (to: string) => (to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`))
  const tabs = sections.filter((s) => ['/', '/money', '/sales', '/me'].includes(s.to))
  const more = !tabs.some((t) => under(t.to))
  const split = canCreate ? Math.ceil(tabs.length / 2) : tabs.length
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-20 flex items-center border-t border-line bg-surface/92 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-150 md:hidden"
    >
      {tabs.slice(0, split).map((t) => (
        <Tab key={t.to} {...t} active={under(t.to)} />
      ))}
      {canCreate && (
        <div className="flex flex-1 justify-center">
          <button type="button" aria-label="New" onClick={onNew} className="press flex size-11 items-center justify-center rounded-full bg-primary text-white">
            <Plus size={22} weight="bold" />
          </button>
        </div>
      )}
      {tabs.slice(split).map((t) => (
        <Tab key={t.to} {...t} active={under(t.to)} />
      ))}
      <Tab to="/more" label="More" icon={canCreate ? DotsThree : List} active={more} />
    </nav>
  )
}

function NewSheet({ open, onOpenChange, actions }: { open: boolean; onOpenChange: (open: boolean) => void; actions: typeof NEW_ACTIONS }) {
  const navigate = useNavigate()
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title="New">
      <ul className="grid grid-cols-2 gap-2 pb-1">
        {actions.map((a) => (
          <li key={a.key}>
            <button
              type="button"
              onClick={() => {
                onOpenChange(false)
                void navigate(a.to)
              }}
              className="press flex h-13 w-full items-center gap-3 rounded-md bg-background px-3 text-left font-medium"
            >
              <a.icon size={20} className="text-primary" />
              {a.label}
            </button>
          </li>
        ))}
      </ul>
    </BottomSheet>
  )
}

/** The signed-in frame: session gate, permission gate, navigation. */
export function AppShell() {
  const { session, isPending, error, refetch, can } = useSession()
  const location_ = useLocation()
  const matches = useMatches()
  const mobile = useIsMobile()
  const [searchOpen, setSearchOpen] = useState(false)
  const [newOpen, setNewOpen] = useState(false)
  const shell = useMemo(() => ({ openSearch: () => setSearchOpen(true), openNew: () => setNewOpen(true) }), [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const status = session?.status
  useEffect(() => {
    if (status === 'MFA_ENROLL') location.assign('/settings/mfa?required=true')
    if (status === 'PASSWORD_CHANGE') location.assign('/account/password')
  }, [status])

  if (isPending) return <Splash />
  if (error)
    return (
      <main className="flex min-h-dvh items-center justify-center">
        <ErrorState title="Numa could not start" message={error.message} onRetry={() => void refetch()} />
      </main>
    )
  if (status === 'ANONYMOUS' || status === 'MFA_VERIFY') {
    const next = location_.pathname + location_.search
    return <Navigate to={next === '/' ? '/signin' : `/signin?next=${encodeURIComponent(next)}`} replace />
  }
  if (status !== 'OK') return <Splash />

  const home = can('DASHBOARD_VIEW')
  if (!home && location_.pathname === '/') return <Navigate to="/me" replace />
  const sections = [...SECTIONS, ...(home ? [] : [MY_PAY])].filter((s) => can(...s.perm))
  const actions = NEW_ACTIONS.filter((a) => can(...a.perm))
  const allowed = matches.every((m) => can(...(((m.handle as { perm?: string[] } | undefined)?.perm) ?? [])))

  return (
    <ShellContext.Provider value={shell}>
      <TooltipProvider delayDuration={300}>
        <a href="#content" className="sr-only z-50 rounded-md bg-surface px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
          Skip to content
        </a>
        <div className="flex min-h-dvh">
          <Sidebar sections={sections} settings={can(...SETTINGS.perm)} />
          <div data-shell-content className="min-w-0 flex-1">
            <TopBar actions={actions} onSearch={shell.openSearch} />
            <main id="content" tabIndex={-1} className="mx-auto max-w-[1168px] px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] outline-none md:px-6 md:pb-12">
              {allowed ? (
                <Outlet />
              ) : (
                <EmptyState
                  title="You do not have access to this page"
                  body="Ask the owner of your company account to give you access."
                  action={
                    <Button asChild variant="secondary">
                      <Link to="/">Go to Home</Link>
                    </Button>
                  }
                />
              )}
            </main>
          </div>
        </div>
        {mobile && <TabBar sections={sections} canCreate={actions.length > 0} onNew={shell.openNew} />}
        {mobile && <NewSheet open={newOpen} onOpenChange={setNewOpen} actions={actions} />}
        {searchOpen && (
          <Suspense>
            <CommandMenu open={searchOpen} onOpenChange={setSearchOpen} />
          </Suspense>
        )}
        <OfflineNotice />
        <ScrollRestoration />
      </TooltipProvider>
    </ShellContext.Provider>
  )
}
