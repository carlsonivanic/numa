// What the Stock screens share: the API shapes, the few lists and small formatters.
import { useQuery } from '@tanstack/react-query'
import { fetchAll, useRefresh } from '@/features/sales/shared/data'
import { api } from '@/lib/api'
import { useSession } from '@/lib/session'
import { toast } from 'sonner'

export const STOCK_TABS = [
  { to: '/stock', label: 'Products', end: true },
  { to: '/stock/movements', label: 'Movements' },
  { to: '/stock/equipment', label: 'Equipment' },
]

export interface Product {
  id: string
  code: string
  name: string
  description: string | null
  unit: string
  categoryId: string | null
  categoryCode: string | null
  categoryName: string | null
  costingMethod: string
  trackInventory: boolean
  minimumStock: number
  sellingPrice: number | null
  inventoryAccountCode: string | null
  cogsAccountCode: string | null
  salesAccountCode: string | null
  active: boolean
}
export interface Balance {
  productId: string
  quantity: number
  averageCost: number
  totalValue: number
  belowMinimum: boolean
}
export type MovementType = 'PURCHASE' | 'SALE' | 'ADJUSTMENT_IN' | 'ADJUSTMENT_OUT' | 'PRODUCTION_IN' | 'PRODUCTION_OUT' | 'TRANSFER_IN' | 'TRANSFER_OUT'
export interface Movement {
  id: string
  productId: string
  productName: string
  transactionType: MovementType
  transactionDate: string
  quantity: number
  unitCost: number
  totalCost: number
  unitPrice: number | null
  referenceNumber: string | null
  notes: string | null
  balanceAfter: number
  journalTransactionId: string | null
  journalTransactionNumber: string | null
  journalStatus: 'DRAFT' | 'POSTED' | 'VOID' | null
}
export interface Layer {
  id: string
  layerDate: string
  remainingQuantity: number
  unitCost: number
  fullyConsumed: boolean
}
export interface Category {
  id: string
  code: string
  name: string
  active: boolean
}

export const MOVEMENT_WORD: Record<MovementType, string> = {
  PURCHASE: 'Bought',
  SALE: 'Sold',
  ADJUSTMENT_IN: 'Count up',
  ADJUSTMENT_OUT: 'Count down',
  PRODUCTION_IN: 'Made',
  PRODUCTION_OUT: 'Used to make',
  TRANSFER_IN: 'Moved in',
  TRANSFER_OUT: 'Moved out',
}
export const comesIn = (type: MovementType) => type === 'PURCHASE' || type.endsWith('_IN')

const quantity = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 })
export const formatQty = (n: number, unit?: string) => `${quantity.format(n)}${unit ? ` ${unit}` : ''}`
/** "1.250,5" -> 1250.5. null = not a number. */
export function parseQty(text: string): number | null {
  const clean = text.trim().replace(/\./g, '').replace(',', '.')
  return /^\d+(\.\d+)?$/.test(clean) ? Number(clean) : null
}

export const useProducts = () => useQuery({ queryKey: ['products'], queryFn: () => fetchAll<Product>('/api/products') })
export const useBalances = () => useQuery({ queryKey: ['balances'], queryFn: () => fetchAll<Balance>('/api/inventory/balances') })
export const useCategories = () =>
  useQuery({ queryKey: ['product-categories'], queryFn: () => fetchAll<Category>('/api/products/categories') })

/** Turns a draft book entry into a saved one. */
export function useSaveToBooks() {
  const refresh = useRefresh()
  const { can } = useSession()
  return {
    can: can('TRANSACTION_POST'),
    save: async (transactionId: string) => {
      try {
        await api(`/api/transactions/${transactionId}/post`, { method: 'POST' })
        toast.success('Saved to books')
      } catch (e) {
        const message = e instanceof Error ? e.message : 'The request did not work. Try again.'
        if (message.startsWith('Account not specified'))
          toast.error('This entry has no money account yet.', {
            action: { label: 'Open the entry', onClick: () => window.location.assign(`/transactions/${transactionId}`) },
          })
        else toast.error(message)
      }
      await refresh()
    },
  }
}
