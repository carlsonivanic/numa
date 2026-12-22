import { Plus, UsersThree } from '@phosphor-icons/react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { type Column, DataList, DetailPanel, EmptyState, PageHeader, SearchField, StatusDot, useDetailParam } from '@/components/kit'
import { Button } from '@/components/ui/button'
import { useOpenKey } from '@/features/sales/shared/data'
import { formatDate } from '@/lib/format'
import { useSession } from '@/lib/session'
import { EMPLOYMENT, type Person, TEAM_TABS, usePeople } from './data'
import { PersonDetail } from './person'
import { PersonForm } from './person-form'

export default function People() {
  const { can } = useSession()
  const detail = useDetailParam('person')
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [inactive, setInactive] = useState(false)
  const people = usePeople()
  const formOpen = params.get('new') === 'person' && can('EMPLOYEE_CREATE')
  const formKey = useOpenKey(formOpen)

  const needle = search.trim().toLowerCase()
  const rows = (people.data ?? []).filter(
    (p) => (inactive || p.active) && `${p.name} ${p.jobTitle ?? ''} ${p.department ?? ''} ${p.employeeId}`.toLowerCase().includes(needle),
  )

  const columns: Column<Person>[] = [
    { key: 'name', header: 'Name', slot: 'title', cell: (p) => <span className="font-medium" title={p.name}>{p.name}</span> },
    {
      key: 'job',
      header: 'Job',
      slot: 'subtitle',
      cell: (p) => <span className="text-muted">{[p.jobTitle, p.department].filter(Boolean).join(', ') || 'No job title'}</span>,
    },
    { key: 'type', header: 'Contract', slot: 'value', cell: (p) => <span className="text-muted">{EMPLOYMENT[p.employmentType]}</span>, className: '[html[data-panel]_&]:max-2xl:hidden' },
    { key: 'since', header: 'Since', align: 'right', cell: (p) => <span className="num">{formatDate(p.hireDate)}</span>, className: '[html[data-panel]_&]:hidden' },
    { key: 'status', header: '', slot: 'meta', cell: (p) => (p.active ? null : <StatusDot>Inactive</StatusDot>) },
  ]

  const addButton = can('EMPLOYEE_CREATE') && (
    <Button variant="soft" onClick={() => setParams({ new: 'person' }, { replace: true })}>
      <Plus size={16} weight="bold" /> New person
    </Button>
  )

  return (
    <>
      <PageHeader title="Team" tabs={TEAM_TABS} actions={addButton} />
      <SearchField
        value={search}
        onChange={setSearch}
        placeholder="Search people"
        className="mb-3"
        filterCount={inactive ? 1 : 0}
        onClearFilters={() => setInactive(false)}
        filters={
          <label className="flex min-h-11 items-center gap-2 md:min-h-8">
            <input type="checkbox" checked={inactive} onChange={(e) => setInactive(e.target.checked)} className="size-4 accent-primary" />
            Show inactive people
          </label>
        }
      />
      <DataList
        label="People"
        columns={columns}
        rows={rows}
        loading={people.isPending}
        error={people.error?.message}
        onRetry={() => void people.refetch()}
        rowKey={(p) => p.id}
        selectedKey={detail.id}
        onRowClick={(p) => detail.open(p.id)}
        empty={
          needle ? (
            <EmptyState title="Nothing matches" body="Try another word." />
          ) : (
            <EmptyState icon={UsersThree} title="No people yet" body="Add the people you pay. Then you can run payroll." action={addButton} />
          )
        }
      />
      <DetailPanel param="person" title="Person">
        {(id) => <PersonDetail key={id} id={id} />}
      </DetailPanel>
      {formKey > 0 && (
        <PersonForm
          key={formKey}
          open={formOpen}
          onClose={() => setParams({}, { replace: true })}
          onSaved={(p) => setParams({ person: p.id }, { replace: true })}
        />
      )}
    </>
  )
}
