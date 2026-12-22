import { useParams } from 'react-router'
import { PartyPage } from './shared/party-pages'

export default function Customer() {
  const { id } = useParams()
  return <PartyPage key={id} type="client" />
}
