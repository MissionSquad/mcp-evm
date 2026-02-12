/**
 * Built-in EVM chain definitions.
 *
 * Each definition declares the chain's identity and the env var that supplies
 * its RPC URL.  New chains are added here and automatically become available
 * when the operator lists them in `EVM_CHAINS` or sets their RPC URL env var.
 */
export interface ChainDefinition {
  /** Unique lowercase slug used in `EVM_CHAINS` and the tool `chain` parameter. */
  readonly id: string
  /** Human-readable display name. */
  readonly name: string
  /** Decimal EVM chain ID. */
  readonly chainId: number
  /** Name of the env var that holds the RPC URL for this chain. */
  readonly rpcUrlEnvVar: string
}

const BUILTIN_CHAINS: readonly ChainDefinition[] = [
  {
    id: 'ethereum',
    name: 'Ethereum',
    chainId: 1,
    rpcUrlEnvVar: 'ETHEREUM_RPC_URL',
  },
  {
    id: 'base',
    name: 'Base',
    chainId: 8453,
    rpcUrlEnvVar: 'BASE_RPC_URL',
  },
  {
    id: 'hedera',
    name: 'Hedera',
    chainId: 295,
    rpcUrlEnvVar: 'HEDERA_RPC_URL',
  },
]

const CHAIN_MAP: ReadonlyMap<string, ChainDefinition> = new Map(
  BUILTIN_CHAINS.map((c) => [c.id, c]),
)

/** Return the definition for a given chain slug, or `undefined` if unknown. */
export function getChainDefinition(chainId: string): ChainDefinition | undefined {
  return CHAIN_MAP.get(chainId)
}

/** Return all built-in chain definitions (iteration-order stable). */
export function getBuiltinChains(): readonly ChainDefinition[] {
  return BUILTIN_CHAINS
}

/** Return all built-in chain ID slugs. */
export function getBuiltinChainIds(): readonly string[] {
  return BUILTIN_CHAINS.map((c) => c.id)
}
