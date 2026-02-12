import { EvmDecoder } from 'evmdecoder'
import type { Config, DeepPartial } from 'evmdecoder/lib/config.js'
import { appConfig, decoderBaseConfig } from './config.js'

interface DecoderEntry {
  decoderPromise: Promise<EvmDecoder>
  lastUsedAt: number
}

export class DecoderRegistry {
  private readonly entries = new Map<string, DecoderEntry>()

  constructor(
    private readonly baseConfig: DeepPartial<Config>,
    private readonly maxEntries: number,
  ) {}

  public async getDecoder(rpcUrl: string): Promise<EvmDecoder> {
    const now = Date.now()
    const existing = this.entries.get(rpcUrl)
    if (existing) {
      existing.lastUsedAt = now
      return existing.decoderPromise
    }

    this.evictIfNeeded()

    const decoderPromise = this.createDecoder(rpcUrl).catch((error) => {
      // Never keep rejected decoder promises in cache.
      this.entries.delete(rpcUrl)
      throw error
    })

    this.entries.set(rpcUrl, {
      decoderPromise,
      lastUsedAt: now,
    })

    return decoderPromise
  }

  private async createDecoder(rpcUrl: string): Promise<EvmDecoder> {
    const config: DeepPartial<Config> = {
      ...this.baseConfig,
      eth: {
        ...(this.baseConfig.eth ?? {}),
        url: rpcUrl,
      },
    }

    const decoder = new EvmDecoder(config)
    await decoder.initialize()
    return decoder
  }

  private evictIfNeeded(): void {
    if (this.entries.size < this.maxEntries) return

    let lruKey: string | undefined
    let lruTime = Number.POSITIVE_INFINITY

    for (const [key, value] of this.entries.entries()) {
      if (value.lastUsedAt < lruTime) {
        lruTime = value.lastUsedAt
        lruKey = key
      }
    }

    if (lruKey) {
      this.entries.delete(lruKey)
    }
  }
}

export const decoderRegistry = new DecoderRegistry(
  decoderBaseConfig,
  appConfig.decoderPoolMaxEntries,
)
