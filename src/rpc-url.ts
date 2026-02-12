import { UserError } from '@missionsquad/fastmcp'

/**
 * Resolve RPC URL for a specific chain.
 *
 * Priority:
 * 1. Hidden tool arg `rpcUrl` (per-request override).
 * 2. Chain-specific env var (e.g. `BASE_RPC_URL`).
 * 3. Legacy `EVM_RPC_URL` fallback.
 *
 * @throws UserError when no valid rpcUrl is available.
 */
export function resolveRpcUrl(
  extraArgs: Record<string, unknown> | undefined,
  chain: string,
  chainRpcUrls: Record<string, string | undefined>,
  fallbackRpcUrl: string | undefined,
): string {
  // 1. Hidden per-request override.
  const candidate = extraArgs?.rpcUrl
  if (candidate !== undefined) {
    if (typeof candidate !== 'string') {
      throw new UserError('Hidden argument "rpcUrl" must be a string when provided.')
    }
    const trimmed = candidate.trim()
    if (trimmed.length === 0) {
      throw new UserError('Hidden argument "rpcUrl" must be a non-empty string.')
    }
    return trimmed
  }

  // 2. Chain-specific env var.
  const chainUrl = chainRpcUrls[chain]
  if (typeof chainUrl === 'string' && chainUrl.trim().length > 0) {
    return chainUrl.trim()
  }

  // 3. Legacy fallback (EVM_RPC_URL).
  if (typeof fallbackRpcUrl === 'string' && fallbackRpcUrl.trim().length > 0) {
    return fallbackRpcUrl.trim()
  }

  throw new UserError(
    `RPC URL is required for chain "${chain}". ` +
      'Provide hidden extra argument "rpcUrl", set the chain-specific RPC URL env var, or set EVM_RPC_URL.',
  )
}
