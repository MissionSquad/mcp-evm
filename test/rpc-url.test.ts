import { describe, expect, it } from 'vitest'
import { resolveRpcUrl } from '../src/rpc-url.js'

const CHAIN_URLS: Record<string, string | undefined> = {
  ethereum: 'https://eth.example',
  base: 'https://base.example',
  hedera: undefined,
}

describe('resolveRpcUrl', () => {
  it('uses hidden extraArg rpcUrl when provided', () => {
    expect(
      resolveRpcUrl({ rpcUrl: 'https://rpc.example' }, 'ethereum', CHAIN_URLS, 'https://fallback.example'),
    ).toBe('https://rpc.example')
  })

  it('uses chain-specific RPC URL when hidden arg is absent', () => {
    expect(resolveRpcUrl(undefined, 'base', CHAIN_URLS, 'https://fallback.example')).toBe(
      'https://base.example',
    )
  })

  it('falls back to env-configured URL when chain URL is absent', () => {
    expect(resolveRpcUrl(undefined, 'hedera', CHAIN_URLS, 'https://fallback.example')).toBe(
      'https://fallback.example',
    )
  })

  it('throws when all sources are missing', () => {
    expect(() => resolveRpcUrl(undefined, 'hedera', CHAIN_URLS, undefined)).toThrow()
  })

  it('prefers hidden arg over chain-specific URL', () => {
    expect(
      resolveRpcUrl({ rpcUrl: 'https://override.example' }, 'base', CHAIN_URLS, undefined),
    ).toBe('https://override.example')
  })

  it('prefers chain-specific URL over legacy fallback', () => {
    expect(
      resolveRpcUrl(undefined, 'ethereum', CHAIN_URLS, 'https://fallback.example'),
    ).toBe('https://eth.example')
  })
})
