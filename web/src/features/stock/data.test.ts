import { expect, test } from 'vitest'
import { parseQty } from './data'

test('parseQty reads Indonesian numbers', () => {
  expect(parseQty('1.250,5')).toBe(1250.5)
  expect(parseQty(' 18 ')).toBe(18)
  expect(parseQty('')).toBeNull()
  expect(parseQty('-1')).toBeNull()
  expect(parseQty('abc')).toBeNull()
})
