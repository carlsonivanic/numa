import { useParams } from 'react-router'
import { PartyPage } from '@/features/sales/shared/party-pages'

export default function Vendor() {
  const { id } = useParams()
  return <PartyPage key={id} type="vendor" />
}
