import { describe, expect, it } from 'vitest'
import { resolveRpcUrl } from '../src/rpc-url.js'

describe('resolveRpcUrl', () => {
  it('uses hidden extraArg rpcUrl when provided', () => {
    expect(
      resolveRpcUrl({ rpcUrl: 'https://rpc.example' }, 'https://fallback.example'),
    ).toBe('https://rpc.example')
  })

  it('falls back to env-configured URL when hidden arg is absent', () => {
    expect(resolveRpcUrl(undefined, 'https://fallback.example')).toBe(
      'https://fallback.example',
    )
  })

  it('throws when both hidden arg and fallback are missing', () => {
    expect(() => resolveRpcUrl(undefined, undefined)).toThrow()
  })
})
