import type { FastMCP } from '@missionsquad/fastmcp'
import { UserError } from '@missionsquad/fastmcp'
import { z } from 'zod'
import type { EvmDecoder } from 'evmdecoder'
import { appConfig } from './config.js'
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

type ToolParams = z.ZodObject<z.ZodRawShape>

interface DecoderToolDefinition<TParams extends ToolParams> {
  methodName: string
  name: string
  description: string
  parameters: TParams
  run: (decoder: EvmDecoder, args: z.infer<TParams>) => Promise<unknown>
}

function defineTool<TParams extends ToolParams>(
  definition: DecoderToolDefinition<TParams>,
): DecoderToolDefinition<TParams> {
  return definition
}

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
    description: 'Get block with decoded transactions (default decode=true).',
    parameters: GetBlockSchema,
    run: async (decoder, args) => decoder.getBlock(args.blockNumber, args.decode),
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
    description: 'Get full block with receipts (default decode=true).',
    parameters: GetFullBlockSchema,
    run: async (decoder, args) => decoder.getFullBlock(args.blockNumber, args.decode),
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
    description: 'Get transaction by hash (default decode=true).',
    parameters: GetTransactionSchema,
    run: async (decoder, args) => decoder.getTransaction(args.hash, args.decode),
  }),
  defineTool({
    methodName: 'getTransactionReceipt',
    name: 'evm_get_transaction_receipt',
    description: 'Get transaction receipt (default decode=true).',
    parameters: GetTransactionReceiptSchema,
    run: async (decoder, args) => decoder.getTransactionReceipt(args.hash, args.decode),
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
    description: 'Get internal traces by block number (default decode=true).',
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

/**
 * Append chain availability to a tool description when multiple chains are
 * enabled, so the LLM consumer knows which chains it can target.
 */
function buildDescription(base: string, enabledChains: readonly string[]): string {
  if (enabledChains.length <= 1) return base
  return `${base} Chains: ${enabledChains.join(', ')}.`
}

export function registerEvmTools(server: FastMCP<undefined>): void {
  const { enabledChains, chainRpcUrls, defaultRpcUrl } = appConfig
  const defaultChain = enabledChains[0] ?? 'ethereum'

  for (const tool of decoderTools) {
    // Extend the base schema with an optional `chain` parameter.
    const chainSchema = z
      .string()
      .optional()
      .describe(
        `Target EVM chain. Available: ${enabledChains.join(', ')}. Default: ${defaultChain}.`,
      )

    const extendedParams = (tool.parameters as z.ZodObject<z.ZodRawShape>).extend({
      chain: chainSchema,
    })

    server.addTool({
      name: tool.name,
      description: buildDescription(tool.description, enabledChains),
      parameters: extendedParams,
      execute: async (args, context) => {
        try {
          const { chain: chainArg, ...toolArgs } = args
          const resolvedChain =
            typeof chainArg === 'string' && chainArg.trim().length > 0
              ? chainArg.trim().toLowerCase()
              : defaultChain

          if (!enabledChains.includes(resolvedChain)) {
            throw new UserError(
              `Chain "${resolvedChain}" is not enabled. Available chains: ${enabledChains.join(', ')}.`,
            )
          }

          const rpcUrl = resolveRpcUrl(context.extraArgs, resolvedChain, chainRpcUrls, defaultRpcUrl)
          const decoder = await decoderRegistry.getDecoder(rpcUrl)
          const run = tool.run as (decoder: EvmDecoder, args: unknown) => Promise<unknown>
          const result = await run(decoder, toolArgs)
          const normalized = await normalizeDecodedResponse(decoder, result)
          return stringifyResult(normalized)
        } catch (error) {
          throw toUserError(error, `Tool ${tool.name} failed`)
        }
      },
    })
  }
}
