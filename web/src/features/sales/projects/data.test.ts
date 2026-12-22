import { expect, test } from 'vitest'
import { billedAndPaid, type InvoiceRef } from './data'

const invoice = (id: string, status: InvoiceRef['status'], total: number) => ({ id, status, total, number: id, date: '2030-01-01' })

test('drafts and cancelled invoices do not count; paid is total minus open', () => {
  const invoices = [invoice('a', 'PARTIAL', 100), invoice('b', 'DRAFT', 50), invoice('c', 'CANCELLED', 70), invoice('d', 'PAID', 30)]
  expect(billedAndPaid(invoices, [{ id: 'a', balance: 40 }])).toEqual({ billed: 130, paid: 90 })
})
