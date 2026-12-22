import { useQueries, useQuery } from '@tanstack/react-query'
import { Kanban, Plus } from '@phosphor-icons/react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { type Column, DataList, EmptyState, Money, PageHeader, SearchField, StatusDot } from '@/components/kit'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { formatRp } from '@/lib/format'
import { useSession } from '@/lib/session'
import { fetchAll, SALES_TABS, useOpenKey } from '../shared/data'
import { billedAndPaid, type Project, PROJECT_STATUS, type ProjectDetail, useSalesRows } from './data'
import { ProjectForm } from './form'

type Row = Project & { billed?: number; paid?: number }

export default function Projects() {
  const { can } = useSession()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [archived, setArchived] = useState(false)
  const [adding, setAdding] = useState(false)
  const formKey = useOpenKey(adding)
  const projects = useQuery({ queryKey: ['projects'], queryFn: () => fetchAll<Project>('/api/numa/projects'), enabled: can('PROJECT_VIEW') })
  const sales = useSalesRows()
  // shortcut: one request per project for its invoices; add billed and paid to the list endpoint past ~100 projects.
  const details = useQueries({
    queries: (projects.data ?? []).map((p) => ({ queryKey: ['project', p.id], queryFn: () => api<ProjectDetail>(`/api/numa/projects/${p.id}`) })),
  })

  const needle = search.trim().toLowerCase()
  const rows: Row[] = (projects.data ?? [])
    .map((p, i) => ({ ...p, ...(details[i]?.data && sales.data ? billedAndPaid(details[i].data.invoices, sales.data) : {}) }))
    .filter((p) => (archived || p.status !== 'ARCHIVED') && `${p.name} ${p.code} ${p.clientName ?? ''}`.toLowerCase().includes(needle))

  const money = (v: number | undefined | null) => (v == null ? <span className="text-muted">–</span> : <Money value={v} muted={v === 0} />)
  const columns: Column<Row>[] = [
    { key: 'name', header: 'Project', slot: 'title', cell: (p) => <span className="font-medium" title={p.name}>{p.name}</span> },
    { key: 'client', header: 'Customer', slot: 'subtitle', cell: (p) => <span className="text-muted">{p.clientName ?? 'No customer'}</span>, className: 'max-w-48 truncate' },
    {
      key: 'progress',
      header: 'Progress',
      slot: 'meta',
      cell: (p) => (
        <span className="inline-flex items-center gap-2">
          {p.status !== 'ACTIVE' && <StatusDot tone={PROJECT_STATUS[p.status][1]}>{PROJECT_STATUS[p.status][0]}</StatusDot>}
          {p.status === 'ACTIVE' && <span className="num">{p.progress}% done</span>}
        </span>
      ),
    },
    { key: 'value', header: 'Price', slot: 'value', align: 'right', cell: (p) => money(p.contractValue) },
    { key: 'billed', header: 'Billed', align: 'right', cell: (p) => money(p.billed), className: 'max-lg:hidden' },
    { key: 'paid', header: 'Paid', align: 'right', cell: (p) => (p.paid == null ? '' : formatRp(p.paid)), className: 'max-lg:hidden' },
  ]

  const addButton = can('PROJECT_CREATE') && (
    <Button variant="soft" onClick={() => setAdding(true)}>
      <Plus size={16} weight="bold" /> New project
    </Button>
  )

  return (
    <>
      <PageHeader title="Sales" tabs={SALES_TABS} actions={addButton} />
      <SearchField
        value={search}
        onChange={setSearch}
        placeholder="Search projects"
        className="mb-3"
        filterCount={archived ? 1 : 0}
        onClearFilters={() => setArchived(false)}
        filters={
          <label className="flex min-h-11 items-center gap-2 md:min-h-8">
            <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} className="size-4 accent-primary" />
            Show archived projects
          </label>
        }
      />
      {!can('PROJECT_VIEW') ? (
        <EmptyState title="You do not have access to projects" />
      ) : (
        <DataList
          label="Projects"
          columns={columns}
          rows={rows}
          loading={projects.isPending}
          error={projects.error?.message}
          onRetry={() => void projects.refetch()}
          rowKey={(p) => p.id}
          onRowClick={(p) => void navigate(`/sales/projects/${p.id}`)}
          empty={
            needle ? (
              <EmptyState title="Nothing matches" body="Try another word." />
            ) : (
              <EmptyState icon={Kanban} title="No projects yet" body="Group a job: its steps, when the customer pays and what you earn on it." action={addButton} />
            )
          }
        />
      )}
      {formKey > 0 && (
        <ProjectForm key={formKey} open={adding} onClose={() => setAdding(false)} onSaved={(d) => void navigate(`/sales/projects/${d.project.id}`)} />
      )}
    </>
  )
}
