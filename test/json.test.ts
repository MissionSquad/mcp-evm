import { describe, expect, it } from 'vitest'
import { stringifyResult } from '../src/json.js'

describe('stringifyResult timestamp normalization', () => {
  it('converts epoch timestamp fields into human-readable UTC strings', () => {
    const payload = {
      timestamp: 1_700_000_000,
      nested: {
        timestamp: 1_700_000_000_000,
      },
      logs: [
        {
          timestamp: '0x6553f100',
        },
      ],
    }

    const parsed = JSON.parse(stringifyResult(payload)) as {
      timestamp: string
      nested: { timestamp: string }
      logs: Array<{ timestamp: string }>
    }

    expect(parsed.timestamp).toContain('UTC')
    expect(parsed.nested.timestamp).toContain('UTC')
    expect(parsed.logs[0]?.timestamp).toContain('UTC')
  })

  it('does not alter non-timestamp fields', () => {
    const payload = {
      value: 123,
      time: 456,
      createdAt: 789,
    }

    const parsed = JSON.parse(stringifyResult(payload)) as {
      value: number
      time: number
      createdAt: number
    }

    expect(parsed).toEqual(payload)
  })
})
