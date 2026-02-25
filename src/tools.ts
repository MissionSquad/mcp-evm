import type { FastMCP } from '@missionsquad/fastmcp'
import { z } from 'zod'
import type { EvmDecoder } from 'evmdecoder'
import type { FullBlockResponse, FormattedTransactionResponse } from 'evmdecoder'
import type { FormattedLogEvent } from 'evmdecoder/lib/msgs.js'
import { appConfig } from './config.js'
import { EthBlockParser } from './blockparser.js'
import type { SummarizeOptions } from './blockparser.js'
import { decoderRegistry } from './decoder-registry.js'
import { toUserError } from './errors.js'
import { stringifyResult } from './json.js'
import { normalizeDecodedResponse } from './response-normalizer.js'
import { resolveRpcUrl } from './rpc-url.js'
import {
  ContractInfoSchema,
  DecodeFunctionCallSchema,
  GetBlockSchema,
  GetFeeHistorySchema,
  GetFullBlockSchema,
  GetInternalTransactionSchema,
  GetInternalTransactionsByBlockSchema,
  GetLatestBlockNumberSchema,
  GetPendingTransactionSchema,
  GetPendingTransactionsSchema,
  GetSlimBlockByHashSchema,
  GetSlimBlockSchema,
  GetTransactionReceiptSchema,
  GetTransactionSchema,
} from './schemas.js'

type ToolParams = z.ZodTypeAny

interface DecoderToolDefinition<TParams extends ToolParams> {
  methodName: string
  name: string
  description: string
  parameters: TParams
  run: (decoder: EvmDecoder, args: z.infer<TParams>) => Promise<unknown>
  /** When present, the tool supports natural language summarization via `raw=false` (default). */
  summarize?: (result: unknown, opts: SummarizeOptions) => string
}

function defineTool<TParams extends ToolParams>(
  definition: DecoderToolDefinition<TParams>,
): DecoderToolDefinition<TParams> {
  return definition
}

const parser = new EthBlockParser()

const decoderTools = [
  defineTool({
    methodName: 'decodeFunctionCall',
    name: 'evm_decode_function_call',
    description: 'Decode EVM function input data.',
    parameters: DecodeFunctionCallSchema,
    run: async (decoder, args) => decoder.decodeFunctionCall(args),
  }),
  defineTool({
    methodName: 'decodeFunctionCallV2',
    name: 'evm_decode_function_call_v2',
    description: 'Decode function input and include contractInfo.',
    parameters: DecodeFunctionCallSchema,
    run: async (decoder, args) => decoder.decodeFunctionCallV2(args),
  }),
  defineTool({
    methodName: 'contractInfo',
    name: 'evm_contract_info',
    description: 'Classify and inspect a contract address.',
    parameters: ContractInfoSchema,
    run: async (decoder, args) => decoder.contractInfo(args),
  }),
  defineTool({
    methodName: 'getBlock',
    name: 'evm_get_block',
    description:
      'Get block with decoded transactions. Returns compact natural language summaries by default. WARNING: setting raw=true or onlyContractInteractions=false can produce very large responses.',
    parameters: GetBlockSchema,
    run: async (decoder, args) => decoder.getBlock(args.blockNumber, args.decode),
    summarize: (result, opts) => parser.summarizeBlock(result as FullBlockResponse, opts),
  }),
  defineTool({
    methodName: 'getSlimBlock',
    name: 'evm_get_slim_block',
    description: 'Get slim block (default raw=true).',
    parameters: GetSlimBlockSchema,
    run: async (decoder, args) => decoder.getSlimBlock(args.blockNumber, args.raw),
  }),
  defineTool({
    methodName: 'getSlimBlockByHash',
    name: 'evm_get_slim_block_by_hash',
    description: 'Get slim block by hash (default raw=true).',
    parameters: GetSlimBlockByHashSchema,
    run: async (decoder, args) => decoder.getSlimBlockByHash(args.hash, args.raw),
  }),
  defineTool({
    methodName: 'getFullBlock',
    name: 'evm_get_full_block',
    description:
      'Get full block with receipts. Returns compact natural language summaries by default. WARNING: setting raw=true or onlyContractInteractions=false can produce very large responses.',
    parameters: GetFullBlockSchema,
    run: async (decoder, args) => decoder.getFullBlock(args.blockNumber, args.decode),
    summarize: (result, opts) => parser.summarizeBlock(result as FullBlockResponse, opts),
  }),
  // defineTool({
  //   methodName: 'getPendingTransactions',
  //   name: 'evm_get_pending_transactions',
  //   description: 'Get pending transactions (default decode=false).',
  //   parameters: GetPendingTransactionsSchema,
  //   run: async (decoder, args) => decoder.getPendingTransactions(args.decode),
  // }),
  // defineTool({
  //   methodName: 'getPendingTransaction',
  //   name: 'evm_get_pending_transaction',
  //   description: 'Get one pending transaction by hash.',
  //   parameters: GetPendingTransactionSchema,
  //   run: async (decoder, args) => decoder.getPendingTransaction(args.hash, args.decode),
  // }),
  defineTool({
    methodName: 'getTransaction',
    name: 'evm_get_transaction',
    description:
      'Get transaction by hash. Returns a natural language summary by default. Set raw=true for full decoded data.',
    parameters: GetTransactionSchema,
    run: async (decoder, args) => decoder.getTransaction(args.hash, args.decode),
    summarize: (result, opts) => parser.summarizeTransaction(result as FormattedTransactionResponse, opts),
  }),
  defineTool({
    methodName: 'getTransactionReceipt',
    name: 'evm_get_transaction_receipt',
    description:
      'Get transaction receipt. Returns natural language action summaries by default. Set raw=true for full decoded data.',
    parameters: GetTransactionReceiptSchema,
    run: async (decoder, args) => decoder.getTransactionReceipt(args.hash, args.decode),
    summarize: (result, opts) => {
      if (!Array.isArray(result)) {
        return 'Receipt not available in decoded format. Use decode=true for decoded events.'
      }
      return parser.summarizeLogEvents(result as FormattedLogEvent[], opts)
    },
  }),
  defineTool({
    methodName: 'getInternalTransaction',
    name: 'evm_get_internal_transaction',
    description: 'Get internal trace for one transaction (default decode=true).',
    parameters: GetInternalTransactionSchema,
    run: async (decoder, args) => decoder.getInternalTransaction(args.hash, args.decode),
  }),
  defineTool({
    methodName: 'getInternalTransactionsByBlock',
    name: 'evm_get_internal_transactions_by_block',
    description:
      'Get internal traces by block number (default decode=true). WARNING: can produce very large responses for blocks with many transactions.',
    parameters: GetInternalTransactionsByBlockSchema,
    run: async (decoder, args) =>
      decoder.getInternalTransactionsByBlock(args.blockNumber, args.decode),
  }),
  defineTool({
    methodName: 'getFeeHistory',
    name: 'evm_get_fee_history',
    description: 'Get fee history.',
    parameters: GetFeeHistorySchema,
    run: async (decoder, args) => decoder.getFeeHistory(args.blockCount, args.blockTarget),
  }),
  defineTool({
    methodName: 'getLatestBlockNumber',
    name: 'evm_get_latest_block_number',
    description: 'Get latest block number.',
    parameters: GetLatestBlockNumberSchema,
    run: async (decoder) => decoder.getLatestBlockNumber(),
  }),
] as const

export const EVM_DECODER_PUBLIC_METHODS = decoderTools.map((tool) => tool.methodName)
export const EVM_TOOL_NAMES = decoderTools.map((tool) => tool.name)

export function registerEvmTools(server: FastMCP<undefined>): void {
  for (const tool of decoderTools) {
    server.addTool({
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
      execute: async (args, context) => {
        try {
          const rpcUrl = resolveRpcUrl(context.extraArgs, appConfig.defaultRpcUrl)
          const decoder = await decoderRegistry.getDecoder(rpcUrl)
          const run = tool.run as (decoder: EvmDecoder, args: unknown) => Promise<unknown>
          const result = await run(decoder, args)

          // When the tool supports summarization and `raw` is not explicitly true,
          // return a plain-text natural language summary instead of the full payload.
          // Summarization requires decoded data, so skip when decode=false.
          const argsObj = args as Record<string, unknown>
          if (tool.summarize && argsObj.raw !== true && argsObj.decode !== false) {
            const opts: SummarizeOptions = {
              expandAddresses: argsObj.expandAddresses === true,
              includeZeroAmounts: argsObj.includeZeroAmounts === true,
              onlyContractInteractions: argsObj.onlyContractInteractions !== false,
            }
            return tool.summarize(result, opts)
          }

          const normalized = await normalizeDecodedResponse(decoder, result)
          return stringifyResult(normalized)
        } catch (error) {
          throw toUserError(error, `Tool ${tool.name} failed`)
        }
      },
    })
  }
}
