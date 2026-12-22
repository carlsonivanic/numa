import { describe, expect, it } from 'vitest'
import { nextCode } from './code'

describe('nextCode', () => {
  it('follows the last sibling and keeps the width', () => {
    expect(nextCode('6.1', ['6.1.01', '6.1.09', '6.1.02'])).toBe('6.1.10')
    expect(nextCode('6.1', [])).toBe('6.1.01')
    expect(nextCode('6', ['6.1', '6.2'])).toBe('6.3')
  })
})
