import { describe, expect, it } from 'vitest'
import { explain, periodText } from './data'

describe('tax dates in plain words', () => {
  it('tells pay from report and names the month', () => {
    expect(explain({ name: 'Setor PPh 21', month: 11, year: 2030, dueDate: '2030-12-15' }).text).toBe(
      'PPh 21: the tax you held back from salaries in November 2030. Pay before 15 Dec 2030.',
    )
    expect(explain({ name: 'Lapor SPT PPN', month: 11, year: 2030, dueDate: '2030-12-31' })).toMatchObject({ title: 'Report PPN', tax: 'PPN' })
  })
  it('writes a period', () => {
    expect([periodText('2030-02'), periodText('2030')]).toEqual(['February 2030', '2030'])
  })
})
