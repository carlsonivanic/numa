import { Navigate, useSearchParams } from 'react-router'
import { DocList } from '@/features/sales/shared/doc-list'

export default function PurchasesPage() {
  const [params] = useSearchParams()
  if (params.get('new') === 'vendor') return <Navigate to="/purchases/vendors?new=vendor" replace />
  return <DocList side="purchases" />
}
