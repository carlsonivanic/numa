import { api } from '@/lib/api'

export type AssetStatus = 'ACTIVE' | 'FULLY_DEPRECIATED' | 'DISPOSED'
export interface AssetRow {
  id: string
  assetCode: string
  name: string
  categoryName: string
  purchaseDate: string
  purchaseCost: number
  bookValue: number
  monthlyDepreciation: number
  status: AssetStatus
}
export interface Asset extends AssetRow {
  description: string | null
  categoryId: string
  supplier: string | null
  invoiceNumber: string | null
  serialNumber: string | null
  location: string | null
  brand: string | null
  model: string | null
  custodian: string | null
  condition: 'GOOD' | 'MINOR_DAMAGE' | 'MAJOR_DAMAGE' | null
  lastVerifiedDate: string | null
  hasPhoto: boolean
  disposalDate: string | null
  disposalProceeds: number | null
  notes: string | null
  depreciationMethod: 'STRAIGHT_LINE' | 'DECLINING_BALANCE'
  usefulLifeMonths: number
  depreciationRate: number | null
  residualValue: number
  depreciationStartDate: string | null
  accumulatedDepreciation: number
  depreciationPeriodsCompleted: number
  autoPost: boolean
  purchaseTransactionId: string | null
}
export interface AssetCategory {
  id: string
  name: string
  usefulLifeMonths: number
  depreciationMethod: Asset['depreciationMethod']
}
export interface LossEntry {
  id: string
  assetId: string
  assetName: string
  periodStart: string
  periodEnd: string
  depreciationAmount: number
  bookValue: number
  status: 'PENDING' | 'POSTED' | 'SKIPPED'
}

export const ASSET_STATUS = {
  ACTIVE: ['In use', 'good'],
  FULLY_DEPRECIATED: ['Fully written down', 'neutral'],
  DISPOSED: ['Gone', 'neutral'],
} as const
export const CONDITION = { GOOD: 'Good', MINOR_DAMAGE: 'Small damage', MAJOR_DAMAGE: 'Big damage' } as const
export const METHOD = { STRAIGHT_LINE: 'Same amount each month', DECLINING_BALANCE: 'More in the early years' } as const

/** Spring `Page` of every asset. */
export async function fetchAssets() {
  const all: AssetRow[] = []
  for (let page = 0; ; page++) {
    const next = await api<{ content: AssetRow[]; totalPages?: number; page?: { totalPages: number } }>(
      `/api/fixed-assets?page=${page}&size=100&sort=name`,
    )
    all.push(...next.content)
    if (page + 1 >= (next.totalPages ?? next.page?.totalPages ?? 0)) return all
  }
}

/** The server names a missing journal template or account in its own words. */
export function bookError(message?: string) {
  const template = message?.match(/(?:template not found: |Template jurnal ')([^']+)/i)?.[1]
  if (template) return `The journal template "${template.trim()}" is missing, so Numa cannot make the book entry. Ask your accountant to add it.`
  const account = message?.match(/akun bernama "([^"]+)"/)?.[1]
  return account ? `Your books need exactly one account with the name "${account}". Ask your accountant to add it.` : message
}
