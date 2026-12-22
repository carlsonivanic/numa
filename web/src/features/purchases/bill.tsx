import { useParams } from 'react-router'
import { DocPage } from '@/features/sales/shared/doc-detail'

export default function Bill() {
  const { id = '' } = useParams()
  return <DocPage kind="bill" id={id} />
}
