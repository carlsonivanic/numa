import { expect, test } from 'vitest'
import { ptkpWords } from './data'

test('PTKP in plain words', () => {
  expect(ptkpWords('TK_0')).toBe('Single, no dependants')
  expect(ptkpWords('K_1')).toBe('Married, 1 dependant')
  expect(ptkpWords('K_I_3')).toBe('Married, joint income, 3 dependants')
})
