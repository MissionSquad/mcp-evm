/**
 * @module EthBlockParser
 * @description Parses decoded EVM block/transaction/log data from evmdecoder
 * into natural language narratives. Supports ERC20, Uniswap V3, Gnosis Safe,
 * and Aggregator events.
 *
 * All input types come directly from evmdecoder — no custom input interfaces.
 */

import type { FullBlockResponse, FormattedTransactionResponse } from 'evmdecoder'
import type {
  AddressInfo,
  FormattedBlock,
  FormattedLogEvent,
  Value,
} from 'evmdecoder/lib/msgs.js'
import type { ContractInfo } from 'evmdecoder/lib/abi/contract.js'
import type { DecodedStruct } from 'evmdecoder/lib/abi/decode.js'

// ==========================================
// Type Guards
// ==========================================

/**
 * Narrow `AddressInfo | ContractInfo` to `ContractInfo`.
 * `AddressInfo` only carries `isContract` and `contractName`.
 * `ContractInfo` extends that with `fingerprint`, `contractType`, and `properties`.
 */
function isContractInfo(
  info: AddressInfo | ContractInfo | undefined,
): info is ContractInfo {
  if (!info) return false
  return 'contractType' in info || 'properties' in info || 'fingerprint' in info
}

// ==========================================
// Options & Output Interfaces
// ==========================================

export interface SummarizeOptions {
  /** When true, show full addresses instead of truncated 0x1234...abcd form. */
  expandAddresses?: boolean
  /** When true, include actions with zero token amounts in the output. */
  includeZeroAmounts?: boolean
  /** When true (default), block summaries only include transactions that interact with contracts. */
  onlyContractInteractions?: boolean
}

export interface ParsedAction {
  type: 'TRANSFER' | 'SWAP' | 'APPROVAL' | 'EXECUTION' | 'UNKNOWN'
  description: string
  contract: string

  symbol?: string
  amount?: string
  from?: string
  to?: string

  inputAmount?: string
  inputToken?: string
  outputAmount?: string
  outputToken?: string
}

export interface ParsedTransaction {
  hash: string
  status: 'success' | 'failed' | 'unknown'
  timestamp: Date | null
  summary: string
  initiator: string
  interactedWith: string
  contractType: string | null
  proxyImplementation: string | null
  actions: ParsedAction[]
}

export interface ParsedBlockMetadata {
  number: number | null
  hash: string | null
  timestamp: Date | null
  gasUsageRatio: string
  txCount: number
}

// ==========================================
// The Parser Class
// ==========================================

export class EthBlockParser {
  /**
   * Parse a full decoded block (from `getBlock` or `getFullBlock` with `decode=true`).
   */
  public parseBlock(
    data: FullBlockResponse,
    opts?: SummarizeOptions,
  ): {
    metadata: ParsedBlockMetadata
    transactions: ParsedTransaction[]
  } {
    const metadata = this.parseBlockMetadata(data.block, data.transactions.length)
    const transactions = data.transactions.map((tx) => this.parseTransaction(tx, opts))
    return { metadata, transactions }
  }

  /**
   * Parse a single decoded transaction (from `getTransaction` with `decode=true`,
   * or an element of `FullBlockResponse.transactions`).
   */
  public parseTransaction(
    txData: FormattedTransactionResponse,
    opts?: SummarizeOptions,
  ): ParsedTransaction {
    const tx = txData.transaction
    const toInfo = tx.toInfo

    // 1. Identify Contract & Proxy
    let contractType: string | null = null
    let proxyImpl: string | null = null

    if (isContractInfo(toInfo) && toInfo.contractType) {
      contractType = toInfo.contractType.name
      const proxies = toInfo.contractType.proxies
      if (proxies && proxies.length > 0 && proxies[0].target) {
        proxyImpl = proxies[0].target
      }
    }

    // 2. Parse Actions
    const actions: ParsedAction[] = []

    // 2a. Native ETH Transfer (value > 0)
    const nativeValue = this.safeBigInt(tx.value)
    if (nativeValue > 0n) {
      actions.push({
        type: 'TRANSFER',
        contract: 'Native ETH',
        description: `Transferred ${this.formatWei(nativeValue)} ETH`,
        amount: this.formatWei(nativeValue),
        symbol: 'ETH',
        from: tx.from,
        to: tx.to ?? 'Contract Creation',
      })
    }

    // 2b. Parse Log Events
    for (const log of txData.logEvents) {
      const action = this.parseLogEvent(log, opts)
      if (action) actions.push(action)
    }

    // 3. Generate Summary
    const summary = this.generateSummary(txData, actions)

    // 4. Resolve status: evmdecoder uses 'failure', output uses 'failed'
    let status: ParsedTransaction['status'] = 'unknown'
    if (tx.status === 'success') status = 'success'
    else if (tx.status === 'failure') status = 'failed'

    return {
      hash: tx.hash,
      status,
      timestamp: this.toDate(tx.timestamp),
      summary,
      initiator: tx.from,
      interactedWith: tx.to ?? 'Contract Deployment',
      contractType,
      proxyImplementation: proxyImpl,
      actions,
    }
  }

  /**
   * Parse a single decoded log event into a natural language action.
   * Returns `null` for undecoded logs (no `event` data).
   */
  public parseLogEvent(
    log: FormattedLogEvent,
    opts?: SummarizeOptions,
  ): ParsedAction | null {
    if (!log.event) {
      // Return a basic action for undecoded events so receipts/summaries
      // are never empty when there are logs present.
      const contractLabel = log.addressInfo?.contractName ?? this.addr(log.address, opts)
      const sig =
        log.topics.length > 0 ? this.truncate(log.topics[0]) : 'no topics'
      return {
        type: 'UNKNOWN',
        contract: contractLabel,
        description: `Emitted unrecognized event (${sig}) from ${contractLabel}`,
      }
    }

    const name = log.event.name
    const params = log.event.params

    // Resolve contract-level context via type guard
    const cInfo = isContractInfo(log.addressInfo) ? log.addressInfo : undefined
    const tokenSymbol = cInfo?.properties?.symbol ?? 'Unknown Token'
    const decimals = cInfo?.properties?.decimals ?? 18
    const contractName =
      log.addressInfo?.contractName ??
      cInfo?.properties?.name ??
      this.addr(log.address, opts)

    try {
      // --- 1. Standard Transfer (ERC20/ERC721) ---
      if (name === 'Transfer') {
        const from = this.scalarToString(this.getParamValue(params, 'from')) ?? ''
        const to = this.scalarToString(this.getParamValue(params, 'to')) ?? ''
        const value = this.getParamValue(params, 'value')
        const formattedAmount = this.formatTokenValue(value, decimals)

        return {
          type: 'TRANSFER',
          contract: contractName,
          description: `Transferred ${formattedAmount} ${tokenSymbol} from ${this.addr(from, opts)} to ${this.addr(to, opts)}`,
          amount: formattedAmount,
          symbol: tokenSymbol,
          from,
          to,
        }
      }

      // --- 2. Approval ---
      if (name === 'Approval') {
        const spender = this.scalarToString(this.getParamValue(params, 'spender')) ?? ''
        const value = this.getParamValue(params, 'value')
        const formattedAmount = this.formatTokenValue(value, decimals)

        return {
          type: 'APPROVAL',
          contract: contractName,
          description: `Approved ${this.addr(spender, opts)} to spend ${formattedAmount} ${tokenSymbol}`,
          amount: formattedAmount,
          symbol: tokenSymbol,
        }
      }

      // --- 3. Gnosis Safe Execution ---
      if (name === 'ExecutionFromModuleSuccess') {
        const module = this.scalarToString(this.getParamValue(params, 'module')) ?? ''
        return {
          type: 'EXECUTION',
          contract: contractName || 'Gnosis Safe',
          description: `Executed transaction via module: ${this.addr(module, opts)}`,
          from: module,
        }
      }

      // --- 4. Uniswap V3 Swap ---
      if (name === 'Swap' && this.getParamValue(params, 'amount0') !== undefined) {
        const rawAmt0 = this.safeBigInt(this.getParamValue(params, 'amount0'))
        const rawAmt1 = this.safeBigInt(this.getParamValue(params, 'amount1'))

        const amount0 = this.toSigned256(rawAmt0)
        const amount1 = this.toSigned256(rawAmt1)

        // Resolve pair token info from ContractInfo.properties (TokenPair shape)
        const sym0 = cInfo?.properties?.token0?.info?.properties?.symbol ?? 'Token0'
        const dec0 = cInfo?.properties?.token0?.info?.properties?.decimals ?? 18
        const sym1 = cInfo?.properties?.token1?.info?.properties?.symbol ?? 'Token1'
        const dec1 = cInfo?.properties?.token1?.info?.properties?.decimals ?? 18

        let desc = ''
        let inAmt = ''
        let inSym = ''
        let outAmt = ''
        let outSym = ''

        // Negative = output from pool (user bought). Positive = input to pool (user sold).
        if (amount0 > 0n && amount1 < 0n) {
          inAmt = this.formatBigIntTokenValue(amount0, dec0)
          inSym = sym0
          outAmt = this.formatBigIntTokenValue(amount1 * -1n, dec1)
          outSym = sym1
        } else if (amount1 > 0n && amount0 < 0n) {
          inAmt = this.formatBigIntTokenValue(amount1, dec1)
          inSym = sym1
          outAmt = this.formatBigIntTokenValue(amount0 * -1n, dec0)
          outSym = sym0
        }

        if (inAmt && outAmt) {
          desc = `Swapped ${inAmt} ${inSym} for ${outAmt} ${outSym}`
        } else {
          desc = `Swap executed on ${sym0}/${sym1}`
        }

        return {
          type: 'SWAP',
          contract: contractName,
          description: desc,
          inputAmount: inAmt,
          inputToken: inSym,
          outputAmount: outAmt,
          outputToken: outSym,
        }
      }

      // --- 5. Aggregator/Router 'Swapped' Event ---
      if (name === 'Swapped') {
        const srcToken = this.scalarToString(this.getParamValue(params, 'srcToken')) ?? ''
        const dstToken = this.scalarToString(this.getParamValue(params, 'dstToken')) ?? ''
        const spent = this.getParamValue(params, 'spentAmount')
        const ret = this.getParamValue(params, 'returnAmount')

        return {
          type: 'SWAP',
          contract: contractName,
          description: `Aggregator Swap: ${this.formatTokenValue(spent, 0)} (Raw) of ${this.addr(srcToken, opts)} for ${this.formatTokenValue(ret, 0)} (Raw) of ${this.addr(dstToken, opts)}`,
          inputAmount: this.scalarToString(spent) ?? '',
          inputToken: srcToken,
          outputAmount: this.scalarToString(ret) ?? '',
          outputToken: dstToken,
        }
      }

      // --- 6. Generic/Unknown Event Fallback ---
      const paramNarrative = params
        .map((p) => {
          let displayVal = this.scalarToString(p.value) ?? JSON.stringify(p.value)
          if (displayVal.startsWith('0x') && displayVal.length === 42) {
            displayVal = this.addr(displayVal, opts)
          }
          if (/^\d{15,}$/.test(displayVal)) {
            displayVal = displayVal.slice(0, 6) + '...'
          }
          return `${this.humanizeCase(p.name ?? p.type)}: ${displayVal}`
        })
        .join(', ')

      return {
        type: 'UNKNOWN',
        contract: contractName,
        description: `Emitted ${this.humanizeCase(name)}${paramNarrative ? ` with ${paramNarrative}` : ''}`,
        symbol: tokenSymbol,
      }
    } catch {
      return {
        type: 'UNKNOWN',
        contract: contractName,
        description: `Emitted ${name} (Parsing Error)`,
      }
    }
  }

  /**
   * Parse multiple log events (e.g. from `getTransactionReceipt` with `decode=true`).
   */
  public parseLogEvents(
    logs: FormattedLogEvent[],
    opts?: SummarizeOptions,
  ): ParsedAction[] {
    const actions: ParsedAction[] = []
    for (const log of logs) {
      const action = this.parseLogEvent(log, opts)
      if (action) actions.push(action)
    }
    return actions
  }

  // ==========================================
  // Text Summarizers (plain-text output for LLM tools)
  // ==========================================

  /**
   * Summarize a full decoded block as plain text with actions nested under
   * each transaction.
   */
  public summarizeBlock(data: FullBlockResponse, opts?: SummarizeOptions): string {
    const metadata = this.parseBlockMetadata(data.block, data.transactions.length)
    const onlyContracts = opts?.onlyContractInteractions !== false

    const lines: string[] = []
    lines.push(
      `Block ${metadata.number ?? 'pending'} | ${this.formatDate(metadata.timestamp)} | Gas: ${metadata.gasUsageRatio} | ${metadata.txCount} transactions`,
    )

    let txIdx = 0
    for (const txData of data.transactions) {
      // Filter: skip simple EOA-to-EOA transfers when onlyContractInteractions
      if (onlyContracts && !this.isContractInteraction(txData)) continue

      txIdx++
      const tx = this.parseTransaction(txData, opts)
      const actions = this.filterActions(tx.actions, opts)
      const tag = tx.status === 'success' ? 'OK' : tx.status === 'failed' ? 'FAIL' : '??'

      lines.push('')
      lines.push(`${txIdx}. [${tag}] ${this.addr(tx.hash, opts)}: ${tx.summary}`)
      for (const action of actions) {
        lines.push(`   - ${action.description}`)
      }
    }

    return lines.join('\n')
  }

  /**
   * Summarize a single decoded transaction as plain text.
   */
  public summarizeTransaction(
    txData: FormattedTransactionResponse,
    opts?: SummarizeOptions,
  ): string {
    const parsed = this.parseTransaction(txData, opts)
    const raw = txData.transaction
    const actions = this.filterActions(parsed.actions, opts)

    const statusLabel =
      parsed.status === 'success' ? 'Success' : parsed.status === 'failed' ? 'Failed' : 'Unknown'

    const lines: string[] = []

    // Line 1: Hash, status, time
    lines.push(
      `Transaction ${this.addr(parsed.hash, opts)} | ${statusLabel} | ${this.formatDate(parsed.timestamp)}`,
    )

    // Line 2: Value + Gas
    const metaParts: string[] = []
    const nativeValue = this.safeBigInt(raw.value)
    if (nativeValue > 0n) {
      metaParts.push(`Value: ${this.formatWei(nativeValue)} ETH`)
    }
    const gasUsed = Number(raw.gasUsed)
    const gasLimit = Number(raw.gas)
    if (gasUsed > 0) {
      const pct =
        gasLimit > 0 ? ` of ${gasLimit} (${((gasUsed / gasLimit) * 100).toFixed(1)}%)` : ''
      metaParts.push(`Gas: ${gasUsed}${pct}`)
    }
    if (metaParts.length > 0) {
      lines.push(metaParts.join(' | '))
    }

    // Line 3: Summary with contract type info
    let summaryLine = parsed.summary
    if (parsed.contractType) {
      summaryLine += ` (${parsed.contractType}`
      if (parsed.proxyImplementation) {
        summaryLine += `, proxy: ${this.addr(parsed.proxyImplementation, opts)}`
      }
      summaryLine += ')'
    }
    lines.push(summaryLine)

    // Line 4: Function call params (if decoded)
    if (raw.call && raw.call.params.length > 0) {
      lines.push(`  ${this.formatCallParams(raw.call.params, opts)}`)
    }

    // Line 5: Contract creation
    if (raw.contractAddress) {
      const cName = raw.contractAddressInfo?.contractName ?? ''
      const label = cName ? `${cName} at ` : ''
      lines.push(`Deployed ${label}${this.addr(raw.contractAddress, opts)}`)
    }

    // Line 6: From / To
    lines.push(
      `From ${this.addr(parsed.initiator, opts)} to ${parsed.interactedWith === 'Contract Deployment' ? 'Contract Deployment' : this.addr(parsed.interactedWith, opts)}`,
    )

    // Actions
    if (actions.length > 0) {
      lines.push('Actions:')
      for (const action of actions) {
        lines.push(`- ${action.description}`)
      }
    }

    return lines.join('\n')
  }

  /**
   * Summarize a single decoded log event as plain text.
   */
  public summarizeLogEvent(log: FormattedLogEvent, opts?: SummarizeOptions): string {
    const action = this.parseLogEvent(log, opts)
    if (!action) return `Undecoded log from ${this.addr(log.address, opts)}`
    return action.description
  }

  /**
   * Summarize multiple log events as plain text (e.g. from a transaction receipt).
   */
  public summarizeLogEvents(logs: FormattedLogEvent[], opts?: SummarizeOptions): string {
    const actions = this.filterActions(this.parseLogEvents(logs, opts), opts)
    if (actions.length === 0) return 'No decoded events.'
    return actions.map((a) => `- ${a.description}`).join('\n')
  }

  // ==========================================
  // Private Helpers
  // ==========================================

  private parseBlockMetadata(block: FormattedBlock, txCount: number): ParsedBlockMetadata {
    const gasUsed = Number(block.gasUsed)
    const gasLimit = Number(block.gasLimit)
    const gasRatio = gasLimit > 0 ? ((gasUsed / gasLimit) * 100).toFixed(2) + '%' : '0%'

    return {
      number: block.number,
      hash: block.hash,
      timestamp: this.toDate(block.timestamp),
      gasUsageRatio: gasRatio,
      txCount,
    }
  }

  private generateSummary(
    txData: FormattedTransactionResponse,
    actions: ParsedAction[],
  ): string {
    if (txData.transaction.call) {
      const funcName = this.humanizeCase(txData.transaction.call.name)
      const targetName =
        txData.transaction.toInfo?.contractName ?? 'Contract'

      if (funcName.toLowerCase().includes('swap')) {
        const swapAction = actions.find((a) => a.type === 'SWAP')
        if (swapAction) return swapAction.description
      }

      return `Called ${funcName} on ${targetName}`
    }

    const executions = actions.filter((a) => a.type === 'EXECUTION')
    if (executions.length > 0) return executions[0].description

    const swaps = actions.filter((a) => a.type === 'SWAP')
    if (swaps.length > 0) return `Performed ${swaps.length} Swap(s)`

    const transfers = actions.filter((a) => a.type === 'TRANSFER')
    if (transfers.length === 1) return transfers[0].description
    if (transfers.length > 1) return `Transferred ${transfers.length} assets`

    return 'Executed Transaction'
  }

  /**
   * Determine if a transaction interacts with a contract (vs simple EOA-to-EOA).
   */
  private isContractInteraction(txData: FormattedTransactionResponse): boolean {
    const tx = txData.transaction
    // Contract creation
    if (tx.to === null) return true
    // Has call data beyond bare 0x
    if (tx.input && tx.input.length > 2) return true
    // Target is known to be a contract
    if (tx.toInfo?.isContract) return true
    return false
  }

  /**
   * Filter actions based on summarize options.
   * - `includeZeroAmounts=false` (default): strip actions with a zero amount.
   */
  private filterActions(actions: ParsedAction[], opts?: SummarizeOptions): ParsedAction[] {
    if (opts?.includeZeroAmounts) return actions
    return actions.filter((a) => !this.isZeroAmount(a))
  }

  private isZeroAmount(action: ParsedAction): boolean {
    if (!action.amount) return false
    return /^0(\.0+)?$/.test(action.amount)
  }

  /**
   * Format an address — full when `expandAddresses` is set, truncated otherwise.
   */
  private addr(str: string, opts?: SummarizeOptions): string {
    return opts?.expandAddresses ? str : this.truncate(str)
  }

  /**
   * Format decoded function call parameters as a compact single-line string.
   * Shows up to 4 params; truncates addresses and long values.
   */
  private formatCallParams(
    params: ReadonlyArray<{ name?: string; type: string; value: Value | DecodedStruct }>,
    opts?: SummarizeOptions,
  ): string {
    if (params.length === 0) return ''

    const maxParams = 4
    const displayed = params.slice(0, maxParams).map((p) => {
      const label = p.name ?? p.type
      let val = this.scalarToString(p.value)
      if (val === undefined) val = '(...)'
      if (val.startsWith('0x') && val.length === 42) {
        val = this.addr(val, opts)
      }
      if (val.length > 20) {
        val = val.slice(0, 17) + '...'
      }
      return `${label}=${val}`
    })

    const suffix = params.length > maxParams ? `, (+${params.length - maxParams} more)` : ''
    return displayed.join(', ') + suffix
  }

  /**
   * Extract a named parameter value from decoded event/function params.
   */
  private getParamValue(
    params: ReadonlyArray<{ name?: string; type: string; value: Value | DecodedStruct }>,
    name: string,
  ): Value | DecodedStruct | undefined {
    return params.find((p) => p.name === name)?.value
  }

  /**
   * Convert a `Value | DecodedStruct` to a string.
   * Returns `undefined` for complex nested structs.
   */
  private scalarToString(value: Value | DecodedStruct | undefined): string | undefined {
    if (value === undefined || value === null) return undefined
    if (typeof value === 'string') return value
    if (typeof value === 'number' || typeof value === 'boolean') return String(value)
    if (Array.isArray(value) && value.length > 0) {
      const first = value[0]
      if (typeof first === 'string' || typeof first === 'number' || typeof first === 'boolean') {
        return String(first)
      }
    }
    return undefined
  }

  /**
   * Safely convert a `Value | DecodedStruct` to `bigint`.
   * Returns `0n` for values that cannot be converted.
   */
  private safeBigInt(value: Value | DecodedStruct | number | string | undefined): bigint {
    if (value === undefined || value === null) return 0n
    if (typeof value === 'string' || typeof value === 'number') return BigInt(value)
    if (typeof value === 'boolean') return value ? 1n : 0n
    if (Array.isArray(value) && value.length > 0) {
      const first = value[0]
      if (typeof first === 'string' || typeof first === 'number') return BigInt(first)
    }
    return 0n
  }

  /**
   * Convert a timestamp (unix seconds as number, hex string, or numeric string)
   * to a `Date`, or `null` if unavailable.
   */
  private toDate(timestamp: number | string | undefined): Date | null {
    if (timestamp === undefined) return null
    if (typeof timestamp === 'number') return new Date(timestamp * 1000)
    if (timestamp.startsWith('0x')) {
      const num = parseInt(timestamp, 16)
      return Number.isNaN(num) ? null : new Date(num * 1000)
    }
    const num = Number(timestamp)
    if (!Number.isNaN(num)) return new Date(num * 1000)
    const d = new Date(timestamp)
    return Number.isNaN(d.getTime()) ? null : d
  }

  private formatDate(date: Date | null): string {
    if (!date) return 'Unknown time'
    return date.toISOString().replace('T', ' ').replace('Z', ' UTC')
  }

  private formatWei(value: bigint): string {
    const divisor = 1_000_000_000_000_000_000n
    const integerPart = value / divisor
    const remainder = value % divisor
    const decimalPart = remainder.toString().padStart(18, '0').slice(0, 4)
    return `${integerPart}.${decimalPart}`
  }

  /**
   * Format a `Value | DecodedStruct` as a token amount with decimal places.
   */
  private formatTokenValue(value: Value | DecodedStruct | undefined, decimals: number): string {
    if (value === undefined || value === null) return '0'
    try {
      const valBg = this.safeBigInt(value)
      return this.formatBigIntTokenValue(valBg, decimals)
    } catch {
      return this.scalarToString(value) ?? '0'
    }
  }

  /**
   * Format a `bigint` as a token amount with decimal places.
   */
  private formatBigIntTokenValue(value: bigint, decimals: number): string {
    if (decimals === 0) return value.toString()
    const strVal = value.toString()
    if (strVal.length <= decimals) {
      return '0.' + strVal.padStart(decimals, '0').slice(0, 4)
    }
    const integerPart = strVal.slice(0, strVal.length - decimals)
    const fractionPart = strVal.slice(strVal.length - decimals)
    return `${integerPart}.${fractionPart.slice(0, 4)}`
  }

  /**
   * Convert unsigned uint256 to signed int256 using Two's Complement.
   * Required for Uniswap V3 swap amounts (int256).
   */
  private toSigned256(n: bigint): bigint {
    const MAX_INT256 = (1n << 255n) - 1n
    if (n > MAX_INT256) {
      return n - (1n << 256n)
    }
    return n
  }

  private truncate(str: string): string {
    if (!str || str.length < 10) return str
    return `${str.slice(0, 6)}...${str.slice(-4)}`
  }

  private humanizeCase(text: string): string {
    if (!text) return ''
    return text
      .replace(/([A-Z])/g, ' $1')
      .replace(/^./, (str) => str.toUpperCase())
      .trim()
  }
}
