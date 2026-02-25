import { z } from 'zod'

export const DecodeFunctionCallSchema = z.object({
  input: z
    .string()
    .describe('Hex calldata to decode (for example, transaction input data).'),
  address: z
    .string()
    .optional()
    .describe('Optional contract address to improve ABI matching for decoding.'),
})

export const ContractInfoSchema = z.object({
  address: z.string().describe('Contract address to classify and inspect.'),
})

export const GetBlockSchema = z.object({
  blockNumber: z.number(),
  decode: z
    .boolean()
    .default(true)
    .describe('When true, return decoded transactions and log events.'),
  raw: z
    .boolean()
    .default(false)
    .describe(
      'WARNING: may produce very large responses for blocks with many transactions. When true, return full decoded data instead of natural language summaries.',
    ),
  expandAddresses: z
    .boolean()
    .default(false)
    .describe('When true, show full addresses instead of truncated form.'),
  includeZeroAmounts: z
    .boolean()
    .default(false)
    .describe(
      'WARNING: increases response size. When true, include actions with zero token amounts.',
    ),
  onlyContractInteractions: z
    .boolean()
    .default(true)
    .describe(
      'WARNING: setting to false increases response size significantly. When true, only include transactions that interact with contracts.',
    ),
})

export const GetSlimBlockSchema = z.object({
  blockNumber: z.number(),
  raw: z
    .boolean()
    .default(true)
    .describe('When true, return raw RPC-shaped block fields.'),
})

export const GetSlimBlockByHashSchema = z.object({
  hash: z.string().describe('Block hash.'),
  raw: z
    .boolean()
    .default(true)
    .describe('When true, return raw RPC-shaped block fields.'),
})

export const GetFullBlockSchema = z.object({
  blockNumber: z.number(),
  decode: z
    .boolean()
    .default(true)
    .describe('When true, return decoded transactions and log events.'),
  raw: z
    .boolean()
    .default(false)
    .describe(
      'WARNING: may produce very large responses for blocks with many transactions. When true, return full decoded data instead of natural language summaries.',
    ),
  expandAddresses: z
    .boolean()
    .default(false)
    .describe('When true, show full addresses instead of truncated form.'),
  includeZeroAmounts: z
    .boolean()
    .default(false)
    .describe(
      'WARNING: increases response size. When true, include actions with zero token amounts.',
    ),
  onlyContractInteractions: z
    .boolean()
    .default(true)
    .describe(
      'WARNING: setting to false increases response size significantly. When true, only include transactions that interact with contracts.',
    ),
})

export const GetPendingTransactionsSchema = z.object({
  decode: z
    .boolean()
    .default(false)
    .describe('When true, decode pending transaction call data when possible.'),
})

export const GetPendingTransactionSchema = z.object({
  hash: z.string().describe('Transaction hash.'),
  decode: z
    .boolean()
    .default(true)
    .describe('When true, decode pending transaction call data when possible.'),
})

export const GetTransactionSchema = z.object({
  hash: z.string().describe('Transaction hash.'),
  decode: z
    .boolean()
    .default(true)
    .describe('When true, return decoded transaction and decoded log events.'),
  raw: z
    .boolean()
    .default(false)
    .describe(
      'WARNING: may produce a large response for transactions with many log events. When true, return full decoded data instead of natural language summaries.',
    ),
  expandAddresses: z
    .boolean()
    .default(false)
    .describe('When true, show full addresses instead of truncated form.'),
  includeZeroAmounts: z
    .boolean()
    .default(false)
    .describe(
      'WARNING: increases response size. When true, include actions with zero token amounts.',
    ),
})

export const GetTransactionReceiptSchema = z.object({
  hash: z.string().describe('Transaction hash.'),
  decode: z
    .boolean()
    .default(true)
    .describe('When true, return decoded log events instead of raw receipt shape.'),
  raw: z
    .boolean()
    .default(false)
    .describe(
      'WARNING: may produce a large response for transactions with many log events. When true, return full decoded data instead of natural language summaries.',
    ),
  expandAddresses: z
    .boolean()
    .default(false)
    .describe('When true, show full addresses instead of truncated form.'),
  includeZeroAmounts: z
    .boolean()
    .default(false)
    .describe(
      'WARNING: increases response size. When true, include actions with zero token amounts.',
    ),
})

export const GetInternalTransactionSchema = z.object({
  hash: z.string().describe('Transaction hash.'),
  decode: z
    .boolean()
    .default(true)
    .describe('When true, decode trace call data where possible.'),
})

export const GetInternalTransactionsByBlockSchema = z.object({
  blockNumber: z.number(),
  decode: z
    .boolean()
    .default(true)
    .describe('When true, decode trace call data where possible.'),
})

export const GetFeeHistorySchema = z.object({
  blockCount: z
    .number()
    .describe('Number of recent blocks to include in the fee history window.'),
  blockTarget: z
    .number()
    .describe('Reference block number (for example latest block number).'),
})

export const GetLatestBlockNumberSchema = z.object({})
