import { describe, expect, it } from 'vitest'
import { GetPendingTransactionsSchema } from '../src/schemas.js'

describe('schema defaults', () => {
  it('defaults getPendingTransactions decode to false', () => {
    expect(GetPendingTransactionsSchema.parse({})).toEqual({ decode: false })
  })
})
