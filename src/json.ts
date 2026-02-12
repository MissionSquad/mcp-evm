/**
 * MCP tools commonly return a string payload. This keeps output deterministic.
 */
export function stringifyResult(value: unknown): string {
  const normalized = normalizeTimestamps(value)

  const result = JSON.stringify(
    normalized,
    (_key, currentValue) => {
      if (typeof currentValue === 'bigint') return currentValue.toString()
      return currentValue
    },
    2,
  )

  return result ?? 'null'
}

function normalizeTimestamps(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => normalizeTimestamps(item))
  }

  if (value === null || typeof value !== 'object') {
    return value
  }

  const input = value as Record<string, unknown>
  const output: Record<string, unknown> = {}

  for (const [key, current] of Object.entries(input)) {
    if (key.toLowerCase() === 'timestamp') {
      output[key] = toHumanReadableTimestamp(current)
      continue
    }

    output[key] = normalizeTimestamps(current)
  }

  return output
}

function toHumanReadableTimestamp(value: unknown): unknown {
  const epochValue = parseEpoch(value)
  if (epochValue === undefined) {
    return value
  }

  // Heuristic: EVM timestamps are usually epoch seconds. If the magnitude is too large,
  // treat value as epoch milliseconds.
  const epochMillis = Math.abs(epochValue) < 100_000_000_000 ? epochValue * 1_000 : epochValue
  const date = new Date(epochMillis)

  if (Number.isNaN(date.getTime())) {
    return value
  }

  return date.toISOString().replace('T', ' ').replace('Z', ' UTC')
}

function parseEpoch(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }

  if (typeof value !== 'string') {
    return undefined
  }

  const trimmed = value.trim()
  if (/^0x[0-9a-fA-F]+$/.test(trimmed)) {
    return Number.parseInt(trimmed, 16)
  }

  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    return Number(trimmed)
  }

  return undefined
}
