import { describe, expect, it } from 'vitest'
import { EVM_DECODER_PUBLIC_METHODS, EVM_TOOL_NAMES } from '../src/tools.js'

describe('evmdecoder public method coverage', () => {
  it('includes the supported public methods', () => {
    expect(EVM_DECODER_PUBLIC_METHODS).toEqual([
      'decodeFunctionCall',
      'decodeFunctionCallV2',
      'contractInfo',
      'getBlock',
      'getSlimBlock',
      'getSlimBlockByHash',
      'getFullBlock',
      'getPendingTransactions',
      'getPendingTransaction',
      'getTransaction',
      'getTransactionReceipt',
      'getInternalTransaction',
      'getInternalTransactionsByBlock',
      'getFeeHistory',
      'getLatestBlockNumber',
    ])
  })

  it('registers one MCP tool per method', () => {
    expect(EVM_TOOL_NAMES.length).toBe(15)
    expect(new Set(EVM_TOOL_NAMES).size).toBe(15)
  })
})
