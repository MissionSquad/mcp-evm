import { describe, expect, it, vi } from 'vitest'
import type { EvmDecoder } from 'evmdecoder'
import { normalizeDecodedResponse } from '../src/response-normalizer.js'

function createMockDecoder() {
  return {
    decodeFunctionCall: vi.fn(async () => undefined),
    decodeLogEvent: vi.fn(async () => ({
      eventContractInfo: undefined,
      decodedEventData: undefined,
    })),
  } as unknown as EvmDecoder
}

describe('normalizeDecodedResponse', () => {
  it('adds missing call and removes input for formatted transactions', async () => {
    const decoder = createMockDecoder()
    const decodeFunctionCall = vi.mocked(decoder.decodeFunctionCall)
    decodeFunctionCall.mockResolvedValue({
      name: 'transfer',
      signature: 'transfer(address,uint256)',
      params: [],
    })

    const payload = {
      transaction: {
        hash: '0xhash',
        nonce: 1,
        input: '0xa9059cbb',
        to: '0x1111111111111111111111111111111111111111',
      },
    }

    const normalized = (await normalizeDecodedResponse(decoder, payload)) as {
      transaction: {
        hash: string
        nonce: number
        to: string | null
        input?: string
        call?: unknown
      }
    }

    expect(normalized.transaction.call).toBeDefined()
    expect(normalized.transaction.input).toBeUndefined()
    expect(decodeFunctionCall).toHaveBeenCalledTimes(1)
  })

  it('does not enrich raw transactions (nonce string)', async () => {
    const decoder = createMockDecoder()
    const decodeFunctionCall = vi.mocked(decoder.decodeFunctionCall)

    const payload = {
      hash: '0xhash',
      nonce: '0x1',
      input: '0xa9059cbb',
      to: '0x1111111111111111111111111111111111111111',
    }

    const normalized = (await normalizeDecodedResponse(decoder, payload)) as {
      input?: string
      call?: unknown
    }

    expect(normalized.input).toBe('0xa9059cbb')
    expect(normalized.call).toBeUndefined()
    expect(decodeFunctionCall).not.toHaveBeenCalled()
  })

  it('adds missing event data for formatted log events', async () => {
    const decoder = createMockDecoder()
    const decodeLogEvent = vi.mocked(decoder.decodeLogEvent)
    decodeLogEvent.mockResolvedValue({
      eventContractInfo: undefined,
      decodedEventData: {
        name: 'Transfer',
        signature: 'Transfer(address,address,uint256)',
        params: [],
      },
    })

    const payload = {
      logIndex: 0,
      blockNumber: 1,
      transactionIndex: 0,
      address: '0x1111111111111111111111111111111111111111',
      data: '0x',
      topics: ['0xddf252ad'],
      timestamp: 1,
    }

    const normalized = (await normalizeDecodedResponse(decoder, payload)) as {
      event?: unknown
    }

    expect(normalized.event).toBeDefined()
    expect(decodeLogEvent).toHaveBeenCalledTimes(1)
  })

  it('removes input when call already exists', async () => {
    const decoder = createMockDecoder()

    const payload = {
      hash: '0xhash',
      nonce: 1,
      input: '0xa9059cbb',
      to: '0x1111111111111111111111111111111111111111',
      call: {
        name: 'transfer',
        signature: 'transfer(address,uint256)',
        params: [],
      },
    }

    const normalized = (await normalizeDecodedResponse(decoder, payload)) as {
      input?: string
      call?: unknown
    }

    expect(normalized.call).toBeDefined()
    expect(normalized.input).toBeUndefined()
  })
})
