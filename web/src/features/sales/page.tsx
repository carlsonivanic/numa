import { useSearchParams, Navigate } from 'react-router'
import { DocList } from './shared/doc-list'

export default function SalesPage() {
  const [params] = useSearchParams()
  // The New menu and shortcuts may point here for a customer.
  if (params.get('new') === 'customer') return <Navigate to="/sales/customers?new=customer" replace />
  return <DocList side="sales" />
}
