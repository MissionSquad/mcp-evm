import { describe, expect, it } from 'vitest'
import { getBuiltinChainIds, getBuiltinChains, getChainDefinition } from '../src/chains.js'

describe('chain definitions', () => {
  it('includes ethereum, base, and hedera', () => {
    const ids = getBuiltinChainIds()
    expect(ids).toContain('ethereum')
    expect(ids).toContain('base')
    expect(ids).toContain('hedera')
  })

  it('returns undefined for unknown chain', () => {
    expect(getChainDefinition('unknown')).toBeUndefined()
  })

  it('returns correct definition for each built-in chain', () => {
    const ethereum = getChainDefinition('ethereum')
    expect(ethereum).toBeDefined()
    expect(ethereum!.chainId).toBe(1)
    expect(ethereum!.rpcUrlEnvVar).toBe('ETHEREUM_RPC_URL')

    const base = getChainDefinition('base')
    expect(base).toBeDefined()
    expect(base!.chainId).toBe(8453)
    expect(base!.rpcUrlEnvVar).toBe('BASE_RPC_URL')

    const hedera = getChainDefinition('hedera')
    expect(hedera).toBeDefined()
    expect(hedera!.chainId).toBe(295)
    expect(hedera!.rpcUrlEnvVar).toBe('HEDERA_RPC_URL')
  })

  it('getBuiltinChains returns all definitions', () => {
    const chains = getBuiltinChains()
    expect(chains.length).toBe(getBuiltinChainIds().length)
    for (const chain of chains) {
      expect(chain.id).toBeTruthy()
      expect(chain.name).toBeTruthy()
      expect(chain.chainId).toBeGreaterThan(0)
      expect(chain.rpcUrlEnvVar).toBeTruthy()
    }
  })

  it('each chain has a unique id and chainId', () => {
    const chains = getBuiltinChains()
    const ids = chains.map((c) => c.id)
    const chainIds = chains.map((c) => c.chainId)
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(chainIds).size).toBe(chainIds.length)
  })
})
