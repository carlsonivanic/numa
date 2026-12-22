import { useQuery } from '@tanstack/react-query'
import { DownloadSimple } from '@phosphor-icons/react'
import { useSearchParams } from 'react-router'
import { EmptyState, ErrorState, Group, KeyValue, ListRow, Money, Section, SkeletonRows } from '@/components/kit'
import { fieldStyles } from '@/components/ui/input'
import { api } from '@/lib/api'
import { formatDate, formatNumber, toISODate } from '@/lib/format'
import { monthName } from './data'

interface Item {
  transactionNumber: string
  transactionDate: string
  counterpartyName: string | null
  fakturNumber: string | null
  bupotNumber: string | null
  dpp: number | null
  ppn: number | null
  grossAmount: number | null
  taxAmount: number | null
}
interface Ppn {
  data: { keluaranItems: Item[]; masukanItems: Item[]; totals: { totalDppKeluaran: number; totalPpnKeluaran: number; totalDppMasukan: number; totalPpnMasukan: number } }
}
interface Pph {
  data: { items: Item[]; totals: { totalGross: number; totalTax: number } }
}

function Downloads({ links }: { links: [name: string, text: string, href: string][] }) {
  return (
    <Section title="Download">
      <Group>
        {links.map(([name, text, href]) => (
          <ListRow key={name} href={href} title={name} subtitle={text} value={<DownloadSimple size={18} className="text-primary" />} />
        ))}
      </Group>
    </Section>
  )
}

function Items({ title, items, ppn }: { title: string; items: Item[]; ppn?: boolean }) {
  if (!items.length) return null
  return (
    <Section title={title}>
      <Group>
        {items.map((i, n) => (
          <ListRow
            key={`${i.transactionNumber}-${n}`}
            title={i.counterpartyName ?? i.transactionNumber}
            subtitle={`${formatDate(i.transactionDate)} · ${(ppn ? i.fakturNumber : i.bupotNumber) ?? 'No number yet'}`}
            value={formatNumber((ppn ? i.ppn : i.taxAmount) ?? 0)}
            meta={`of ${formatNumber((ppn ? i.dpp : i.grossAmount) ?? 0)}`}
          />
        ))}
      </Group>
    </Section>
  )
}

export function Detail({ tax }: { tax: 'ppn' | 'pph' }) {
  const [params, setParams] = useSearchParams()
  const now = new Date()
  // The month you report now is the last one.
  const month = params.get('month') ?? toISODate(new Date(now.getFullYear(), now.getMonth() - 1, 1)).slice(0, 7)
  const [y, m] = month.split('-').map(Number)
  const range = `startDate=${month}-01&endDate=${toISODate(new Date(y, m, 0))}`
  const months = `startMonth=${month}&endMonth=${month}`
  const ppn = useQuery({ queryKey: ['ppn-detail', month], enabled: tax === 'ppn', queryFn: () => api<Ppn>(`/api/tax-export/ppn-detail?${range}`) })
  const pph = useQuery({ queryKey: ['pph23-detail', month], enabled: tax === 'pph', queryFn: () => api<Pph>(`/api/tax-export/pph23-detail?${range}`) })
  const query = tax === 'ppn' ? ppn : pph
  const report = tax === 'ppn' ? 'ppn-detail' : 'pph23-detail'
  const word = tax === 'ppn' ? 'PPN' : 'PPh 23'
  const count = tax === 'ppn' ? ppn.data && ppn.data.data.keluaranItems.length + ppn.data.data.masukanItems.length : pph.data?.data.items.length
  const files: [string, string, string][] = [
    ['PDF', `The ${word} list of this month.`, `/reports/${report}/export/pdf?${range}`],
    ['Excel', `The ${word} list of this month.`, `/reports/${report}/export/excel?${range}`],
  ]

  return (
    <div className="max-w-2xl">
      <select
        aria-label="Month"
        value={month}
        onChange={(e) => setParams({ month: e.target.value }, { replace: true })}
        className={`${fieldStyles} mb-4 w-56 max-md:w-full`}
      >
        {Array.from({ length: 24 }, (_, back) => {
          const d = new Date(now.getFullYear(), now.getMonth() - back, 1)
          return (
            <option key={back} value={toISODate(d).slice(0, 7)}>
              {monthName(d.getMonth() + 1)} {d.getFullYear()}
            </option>
          )
        })}
      </select>
      {query.isError ? (
        <Group>
          <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        </Group>
      ) : !query.data ? (
        <Group>
          <SkeletonRows rows={4} />
        </Group>
      ) : count === 0 ? (
        <>
          <Group className="mb-6">
            <EmptyState
              title={`No ${word} in ${monthName(m)} ${y}`}
              body={tax === 'ppn' ? 'Entries with PPN details show here with their e-Faktur downloads.' : 'Entries with Bupot details show here with their downloads.'}
            />
          </Group>
          {tax === 'pph' && <Downloads links={[['PPh 21 data (BP21)', 'For Coretax, from payroll.', `/api/tax-export/bp21?${months}`]]} />}
        </>
      ) : ppn.data && tax === 'ppn' ? (
        <>
          <Section>
            <Group className="px-4">
              <KeyValue
                items={[
                  { label: 'PPN on sales', value: <Money value={ppn.data.data.totals.totalPpnKeluaran} /> },
                  { label: 'PPN on purchases', value: <Money value={ppn.data.data.totals.totalPpnMasukan} /> },
                  { label: 'To pay (minus = refund)', value: <Money value={ppn.data.data.totals.totalPpnKeluaran - ppn.data.data.totals.totalPpnMasukan} className="font-semibold" /> },
                ]}
              />
            </Group>
          </Section>
          <Downloads
            links={[
              ['e-Faktur, sales', 'For Coretax.', `/api/tax-export/efaktur-keluaran?${months}`],
              ['e-Faktur, purchases', 'For Coretax.', `/api/tax-export/efaktur-masukan?${months}`],
              ...files,
            ]}
          />
          <Items title="Sales" items={ppn.data.data.keluaranItems} ppn />
          <Items title="Purchases" items={ppn.data.data.masukanItems} ppn />
        </>
      ) : (
        pph.data && (
          <>
            <Section>
              <Group className="px-4">
                <KeyValue
                  items={[
                    { label: 'Paid for services', value: <Money value={pph.data.data.totals.totalGross} /> },
                    { label: 'PPh 23 held back', value: <Money value={pph.data.data.totals.totalTax} className="font-semibold" /> },
                  ]}
                />
              </Group>
            </Section>
            <Downloads
              links={[
                ['Bupot Unifikasi', 'For Coretax.', `/api/tax-export/bupot-unifikasi?${months}`],
                ['PPh 21 data (BP21)', 'For Coretax, from payroll.', `/api/tax-export/bp21?${months}`],
                ...files,
              ]}
            />
            <Items title="Bupot" items={pph.data.data.items} />
          </>
        )
      )}
    </div>
  )
}
