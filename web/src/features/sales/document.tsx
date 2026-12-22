import { useParams } from 'react-router'
import { DocPage } from './shared/doc-detail'

export default function Document({ kind }: { kind: 'quote' | 'invoice' }) {
  const { id = '' } = useParams()
  return <DocPage kind={kind} id={id} />
}
