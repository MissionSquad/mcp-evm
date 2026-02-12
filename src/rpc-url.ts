import { UserError } from '@missionsquad/fastmcp'

/**
 * Resolve RPC URL from hidden tool args or env fallback.
 * @throws UserError when no valid rpcUrl is available.
 */
export function resolveRpcUrl(
  extraArgs: Record<string, unknown> | undefined,
  fallbackRpcUrl: string | undefined,
): string {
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

  if (typeof fallbackRpcUrl === 'string' && fallbackRpcUrl.trim().length > 0) {
    return fallbackRpcUrl.trim()
  }

  throw new UserError(
    'RPC URL is required. Provide hidden extra argument "rpcUrl" or set EVM_RPC_URL.',
  )
}
