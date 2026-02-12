import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'
import { z } from 'zod'
import type { Config, DeepPartial } from 'evmdecoder/lib/config.js'
import { getBuiltinChains, getBuiltinChainIds, getChainDefinition } from './chains.js'

dotenv.config()

const TRUE_FALSE = z.enum(['true', 'false'])

function parseBool(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined) return defaultValue
  return TRUE_FALSE.parse(value) === 'true'
}

const EnvSchema = z.object({
  EVM_RPC_URL: z.string().optional(),
  EVM_ABI_DIRECTORY: z.string().optional(),
  EVM_HTTP_TIMEOUT_MS: z.coerce.number().int().positive().optional(),
  EVM_HTTP_VALIDATE_CERTIFICATE: z.string().optional(),
  EVM_HTTP_KEEP_ALIVE: z.string().optional(),
  EVM_HTTP_MAX_SOCKETS: z.coerce.number().int().positive().optional(),
  EVM_HTTP_MAX_RETRIES: z.coerce.number().int().positive().optional(),
  EVM_HTTP_MAX_BATCH_SPLITS: z.coerce.number().int().positive().optional(),
  EVM_CLIENT_MAX_BATCH_SIZE: z.coerce.number().int().positive().optional(),
  EVM_CLIENT_MAX_BATCH_TIME: z.coerce.number().int().min(0).optional(),
  EVM_CLIENT_INDIVIDUAL_RECEIPTS: z.string().optional(),
  EVM_CLIENT_MAX_RETRY_TIME: z.coerce.number().int().positive().optional(),
  EVM_CLIENT_TRACER_TIMEOUT: z.coerce.number().int().positive().optional(),
  EVM_CONTRACT_INFO_MAX_CACHE_ENTRIES: z.coerce.number().int().positive().optional(),
  EVM_EXPERIMENTAL: z.string().optional(),
  EVM_DECODER_POOL_MAX_ENTRIES: z.coerce.number().int().positive().optional(),

  // Multi-chain: explicit chain list and per-chain RPC URLs.
  EVM_CHAINS: z.string().optional(),
  ETHEREUM_RPC_URL: z.string().optional(),
  BASE_RPC_URL: z.string().optional(),
  HEDERA_RPC_URL: z.string().optional(),
})

const env = EnvSchema.parse(process.env)

const currentDir = dirname(fileURLToPath(import.meta.url))
const defaultAbiDir = resolve(currentDir, '../abis')
const configuredAbiDir = env.EVM_ABI_DIRECTORY?.trim() || defaultAbiDir
const abiDirectory = existsSync(configuredAbiDir) ? configuredAbiDir : ''

/**
 * Determine the list of enabled chain slugs.
 *
 * Resolution order:
 * 1. `EVM_CHAINS` env var (comma-separated explicit list).
 * 2. Auto-detect: any chain whose `*_RPC_URL` env var is set gets enabled.
 *    If only `EVM_RPC_URL` is set (legacy), `ethereum` is enabled.
 * 3. Fallback: `['ethereum']`.
 */
function resolveEnabledChains(): string[] {
  const explicit = env.EVM_CHAINS?.trim()

  if (explicit) {
    const ids = explicit
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)

    const known = getBuiltinChainIds()
    for (const id of ids) {
      if (!getChainDefinition(id)) {
        throw new Error(
          `Unknown chain "${id}" in EVM_CHAINS. Known chains: ${known.join(', ')}`,
        )
      }
    }
    return ids
  }

  // Auto-detect from per-chain env vars.
  const detected: string[] = []
  for (const chain of getBuiltinChains()) {
    const url = process.env[chain.rpcUrlEnvVar]?.trim()
    if (url && url.length > 0) {
      detected.push(chain.id)
    }
  }

  // Legacy fallback: EVM_RPC_URL without a chain-specific var implies ethereum.
  if (detected.length === 0 && env.EVM_RPC_URL?.trim()) {
    detected.push('ethereum')
  }

  // Default when nothing is configured.
  if (detected.length === 0) {
    detected.push('ethereum')
  }

  return detected
}

/**
 * Build a map of chain slug -> RPC URL from environment.
 * `EVM_RPC_URL` acts as a fallback for `ethereum` when `ETHEREUM_RPC_URL` is
 * not set (backward compatibility).
 */
function buildChainRpcUrls(): Record<string, string | undefined> {
  const urls: Record<string, string | undefined> = {}

  for (const chain of getBuiltinChains()) {
    urls[chain.id] = process.env[chain.rpcUrlEnvVar]?.trim() || undefined
  }

  // Backward compat: EVM_RPC_URL seeds ethereum when ETHEREUM_RPC_URL is absent.
  if (!urls['ethereum'] && env.EVM_RPC_URL?.trim()) {
    urls['ethereum'] = env.EVM_RPC_URL.trim()
  }

  return urls
}

export const appConfig = {
  defaultRpcUrl: env.EVM_RPC_URL?.trim() || undefined,
  enabledChains: resolveEnabledChains(),
  chainRpcUrls: buildChainRpcUrls(),
  decoderPoolMaxEntries: env.EVM_DECODER_POOL_MAX_ENTRIES ?? 25,
}

/**
 * Base config applied to every EvmDecoder instance.
 * `eth.url` is injected dynamically per request after rpcUrl resolution.
 */
export const decoderBaseConfig: DeepPartial<Config> = {
  eth: {
    http: {
      timeout: env.EVM_HTTP_TIMEOUT_MS ?? 60_000,
      validateCertificate: parseBool(env.EVM_HTTP_VALIDATE_CERTIFICATE, false),
      requestKeepAlive: parseBool(env.EVM_HTTP_KEEP_ALIVE, true),
      maxSockets: env.EVM_HTTP_MAX_SOCKETS ?? 256,
      maxRetries: env.EVM_HTTP_MAX_RETRIES ?? 10,
      maxBatchSplits: env.EVM_HTTP_MAX_BATCH_SPLITS ?? 15,
    },
    client: {
      maxBatchSize: env.EVM_CLIENT_MAX_BATCH_SIZE ?? 100,
      maxBatchTime: env.EVM_CLIENT_MAX_BATCH_TIME ?? 0,
      individualReceipts: parseBool(env.EVM_CLIENT_INDIVIDUAL_RECEIPTS, true),
      maxRetryTime: env.EVM_CLIENT_MAX_RETRY_TIME ?? 10_000,
      tracerTimeout: env.EVM_CLIENT_TRACER_TIMEOUT ?? 100,
    },
  },
  abi: {
    directory: abiDirectory,
    searchRecursive: true,
    abiFileExtension: '.json',
    fingerprintContracts: true,
    requireContractMatch: false,
    decodeAnonymous: true,
    reconcileStructShapeFromTuples: true,
  },
  contractInfo: {
    maxCacheEntries: env.EVM_CONTRACT_INFO_MAX_CACHE_ENTRIES ?? 25_000,
  },
  experimental: parseBool(env.EVM_EXPERIMENTAL, false),
}
