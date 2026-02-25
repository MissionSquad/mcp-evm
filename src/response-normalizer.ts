import type { EvmDecoder } from 'evmdecoder'
import type { TransactionLog } from 'evmdecoder/lib/abi/repo.js'

export async function normalizeDecodedResponse(
  decoder: EvmDecoder,
  value: unknown,
): Promise<unknown> {
  return normalizeNode(decoder, value)
}

async function normalizeNode(decoder: EvmDecoder, value: unknown): Promise<unknown> {
  if (Array.isArray(value)) {
    return Promise.all(value.map(async (item) => normalizeNode(decoder, item)))
  }

  if (value === null || typeof value !== 'object') {
    return value
  }

  const output: Record<string, unknown> = {}
  const input = value as Record<string, unknown>

  for (const [key, current] of Object.entries(input)) {
    output[key] = await normalizeNode(decoder, current)
  }

  await enrichTransactionCall(decoder, output)
  await enrichLogEventData(decoder, output)

  if (hasNonNullValue(output.call) && 'input' in output) {
    delete output.input
  }

  // Contract creation transactions (to === null) carry the full bytecode in
  // `input`. Strip it to avoid blowing up the response payload.
  if (isContractCreation(output)) {
    delete output.input
  }

  return output
}

async function enrichTransactionCall(
  decoder: EvmDecoder,
  value: Record<string, unknown>,
): Promise<void> {
  if (hasNonNullValue(value.call)) {
    return
  }

  if (!isFormattedTransactionLike(value)) {
    return
  }

  try {
    const decoded = await decoder.decodeFunctionCall({
      input: value.input,
      address: isHexAddress(value.to) ? value.to : undefined,
    })

    if (decoded !== undefined) {
      value.call = decoded
    }
  } catch {
    // Keep original payload when optional enrichment fails.
  }
}

async function enrichLogEventData(
  decoder: EvmDecoder,
  value: Record<string, unknown>,
): Promise<void> {
  if (hasNonNullValue(value.event)) {
    return
  }

  if (!isFormattedLogEventLike(value)) {
    return
  }

  const evt: TransactionLog = {
    address: value.address,
    topics: value.topics,
    data: value.data,
  }

  try {
    const { decodedEventData } = await decoder.decodeLogEvent(evt)
    if (decodedEventData !== undefined) {
      value.event = decodedEventData
    }
  } catch {
    // Keep original payload when optional enrichment fails.
  }
}

function isFormattedTransactionLike(
  value: Record<string, unknown>,
): value is Record<string, unknown> & {
  hash: string
  nonce: number
  input: string
  to: string | null
} {
  return (
    typeof value.hash === 'string' &&
    typeof value.nonce === 'number' &&
    typeof value.input === 'string' &&
    (value.to === null || typeof value.to === 'string')
  )
}

function isFormattedLogEventLike(
  value: Record<string, unknown>,
): value is Record<string, unknown> & {
  address: string
  data: string
  topics: string[]
  logIndex: number | null
  blockNumber: number | null
  transactionIndex: number | null
} {
  return (
    typeof value.address === 'string' &&
    typeof value.data === 'string' &&
    isStringArray(value.topics) &&
    (value.logIndex === null || typeof value.logIndex === 'number') &&
    (value.blockNumber === null || typeof value.blockNumber === 'number') &&
    (value.transactionIndex === null || typeof value.transactionIndex === 'number')
  )
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function hasNonNullValue(value: unknown): boolean {
  return value !== undefined && value !== null
}

function isContractCreation(value: Record<string, unknown>): boolean {
  return (
    typeof value.hash === 'string' &&
    typeof value.nonce === 'number' &&
    typeof value.input === 'string' &&
    value.to === null
  )
}

function isHexAddress(value: unknown): value is string {
  return typeof value === 'string' && /^0x[0-9a-fA-F]{40}$/.test(value)
}
