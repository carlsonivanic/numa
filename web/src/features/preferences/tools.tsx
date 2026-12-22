import type { Icon } from '@phosphor-icons/react'
import { type FormEvent, type MouseEvent, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { EmptyState, Group, ListRow, PageHeader, SearchField, Section } from '@/components/kit'
import { useSession } from '@/lib/session'
import { cn, useIsMobile } from '@/lib/utils'
import { recentTools, rememberTool, searchTools, toolGroups } from './tools-data'

type Groups = ReturnType<typeof toolGroups>

const Tile = ({ icon: IconFor }: { icon: Icon }) => (
  <span className="flex size-8 items-center justify-center rounded-md bg-primary-soft text-primary">
    <IconFor size={18} />
  </span>
)

/** Rows in one white group. `grid`: two columns when there is room. */
function Rows({ grid, items }: { grid?: boolean; items: { href: string; name: string; text: string; icon: Icon; aside?: string }[] }) {
  return (
    <Group className="overflow-hidden">
      {/* -mt-px hides the hairline above the second cell of the first line. */}
      <div className={cn(grid && '-mt-px grid @2xl:grid-cols-2')}>
        {items.map((t) => (
          <ListRow
            key={t.href}
            href={t.href}
            leading={<Tile icon={t.icon} />}
            title={t.name}
            subtitle={<span className="whitespace-normal">{t.text}</span>}
            value={t.aside && <span className="text-caption text-muted">{t.aside}</span>}
            chevron
            className="rounded-none!"
          />
        ))}
      </div>
    </Group>
  )
}

/** The group list at the left of the desktop page. It marks the section at the top of the window. */
function GroupList({ groups, start }: { groups: Groups; start: string | null }) {
  const [active, setActive] = useState<string | undefined>(start ?? groups[0]?.slug)
  // A click keeps its mark until the user scrolls: the last groups cannot reach the top.
  const clicked = useRef(false)
  const go = (slug: string, behavior: ScrollBehavior) => {
    clicked.current = true
    setActive(slug)
    document.getElementById(`tools-${slug}`)?.scrollIntoView({ behavior })
  }

  useEffect(() => {
    if (start) go(start, 'auto')
    const onScroll = () => {
      if (clicked.current) return
      const root = document.documentElement
      const atEnd = window.innerHeight + window.scrollY >= root.scrollHeight - 2
      const passed = groups.filter((g) => (document.getElementById(`tools-${g.slug}`)?.getBoundingClientRect().top ?? Infinity) < 120)
      setActive((atEnd ? groups.at(-1) : (passed.at(-1) ?? groups[0]))?.slug)
    }
    const release = () => (clicked.current = false)
    const inputs = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const
    window.addEventListener('scroll', onScroll, { passive: true })
    inputs.forEach((e) => window.addEventListener(e, release, { passive: true, capture: true }))
    return () => {
      window.removeEventListener('scroll', onScroll)
      inputs.forEach((e) => window.removeEventListener(e, release, { capture: true }))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the list of groups is fixed for a session
  }, [])

  return (
    <nav aria-label="Tool groups" className="sticky top-16 flex max-h-[calc(100dvh-5rem)] flex-col gap-0.5 self-start overflow-y-auto max-lg:hidden">
      {groups.map((g) => (
        <button
          key={g.slug}
          type="button"
          aria-current={active === g.slug || undefined}
          onClick={() => go(g.slug, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth')}
          className={cn(
            'flex min-h-9 shrink-0 items-center gap-2.5 rounded-md px-2.5 text-left font-medium -outline-offset-2',
            active === g.slug ? 'bg-primary-soft text-primary' : '[@media(hover:hover)]:hover:bg-subtle',
          )}
        >
          <g.icon size={18} className={cn('shrink-0', active !== g.slug && 'text-muted')} />
          {g.title}
        </button>
      ))}
    </nav>
  )
}

export function Tools() {
  const { can } = useSession()
  const mobile = useIsMobile()
  const [params] = useSearchParams()
  const [search, setSearch] = useState('')
  const [, redraw] = useState(0)
  // Back from a server page can restore this page from memory: read Recent again.
  useEffect(() => {
    const onShow = () => redraw((n) => n + 1)
    window.addEventListener('pageshow', onShow)
    return () => window.removeEventListener('pageshow', onShow)
  }, [])

  const groups = toolGroups(can)
  const group = groups.find((g) => g.slug === params.get('group'))
  const query = search.trim()
  const found = query ? searchTools(can, query) : []
  const recent = recentTools(can)

  const remember = (e: MouseEvent) => {
    const href = (e.target as Element).closest('a[href]')?.getAttribute('href')
    if (href) rememberTool(href)
  }
  const openFirst = (e: FormEvent) => {
    e.preventDefault()
    if (!found[0]) return
    rememberTool(found[0].href)
    location.assign(found[0].href)
  }

  if (mobile && group)
    return (
      <div onClickCapture={remember}>
        <PageHeader title={group.title} back="/preferences/tools" />
        <Rows items={group.rows} />
      </div>
    )

  const recentSection = recent.length > 0 && (
    <Section title="Recent" className="@container">
      <Rows grid items={recent} />
    </Section>
  )

  return (
    <div onClickCapture={remember}>
      <PageHeader title="Tools" back={mobile ? '/more' : undefined} />
      <form role="search" onSubmit={openFirst} className="mb-4 max-w-md">
        <SearchField value={search} onChange={setSearch} placeholder="Search tools" />
      </form>

      {query ? (
        found.length === 0 ? (
          <Group className="max-w-2xl">
            <EmptyState title="No tool matches" body="Try another word, in English or Indonesian." />
          </Group>
        ) : (
          <div className="max-w-2xl">
            <Rows items={found.map((t) => (mobile ? { ...t, text: t.group } : { ...t, aside: t.group }))} />
          </div>
        )
      ) : mobile ? (
        <>
          {recentSection}
          <Section>
            <Group>
              {groups.map((g) => (
                <ListRow
                  key={g.slug}
                  to={`/preferences/tools?group=${g.slug}`}
                  leading={<Tile icon={g.icon} />}
                  title={g.title}
                  subtitle={g.rows.map((r) => r.name).join(', ')}
                  chevron
                />
              ))}
            </Group>
          </Section>
        </>
      ) : (
        <div className="grid grid-cols-1 items-start gap-x-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <GroupList groups={groups} start={params.get('group')} />
          <div className="@container min-w-0">
            {recentSection}
            {groups.map((g) => (
              <section key={g.slug} id={`tools-${g.slug}`} className="mb-6 scroll-mt-16">
                <div className="flex min-h-8 flex-wrap items-baseline gap-x-2.5 px-1 pb-1">
                  <h2 className="text-section">{g.title}</h2>
                  <p className="text-caption text-muted">{g.purpose}</p>
                </div>
                <Rows grid items={g.rows} />
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
