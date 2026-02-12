import { describe, expect, it } from 'vitest'
import { EVM_DECODER_PUBLIC_METHODS, EVM_TOOL_NAMES } from '../src/tools.js'

const EXPECTED_PUBLIC_METHODS = [
  'decodeFunctionCall',
  'decodeFunctionCallV2',
  'contractInfo',
  'getBlock',
  'getSlimBlock',
  'getSlimBlockByHash',
  'getFullBlock',
  'getTransaction',
  'getTransactionReceipt',
  'getInternalTransaction',
  'getInternalTransactionsByBlock',
  'getFeeHistory',
  'getLatestBlockNumber',
] as const

describe('evmdecoder public method coverage', () => {
  it('includes the supported public methods', () => {
    expect(EVM_DECODER_PUBLIC_METHODS).toEqual(EXPECTED_PUBLIC_METHODS)
  })

  it('registers one MCP tool per method', () => {
    expect(EVM_TOOL_NAMES.length).toBe(EXPECTED_PUBLIC_METHODS.length)
    expect(new Set(EVM_TOOL_NAMES).size).toBe(EXPECTED_PUBLIC_METHODS.length)
  })
})
