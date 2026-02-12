import { z } from 'zod'

export const DecodeFunctionCallSchema = z.object({
  input: z.string(),
  address: z.string().optional(),
})

export const ContractInfoSchema = z.object({
  address: z.string(),
})

export const GetBlockSchema = z.object({
  blockNumber: z.number(),
  decode: z.boolean().default(true),
})

export const GetSlimBlockSchema = z.object({
  blockNumber: z.number(),
  raw: z.boolean().default(true),
})

export const GetSlimBlockByHashSchema = z.object({
  hash: z.string(),
  raw: z.boolean().default(true),
})

export const GetFullBlockSchema = z.object({
  blockNumber: z.number(),
  decode: z.boolean().default(true),
})

export const GetPendingTransactionsSchema = z.object({
  decode: z.boolean().default(false),
})

export const GetPendingTransactionSchema = z.object({
  hash: z.string(),
  decode: z.boolean().default(true),
})

export const GetTransactionSchema = z.object({
  hash: z.string(),
  decode: z.boolean().default(true),
})

export const GetTransactionReceiptSchema = z.object({
  hash: z.string(),
  decode: z.boolean().default(true),
})

export const GetInternalTransactionSchema = z.object({
  hash: z.string(),
  decode: z.boolean().default(true),
})

export const GetInternalTransactionsByBlockSchema = z.object({
  blockNumber: z.number(),
  decode: z.boolean().default(true),
})

export const GetFeeHistorySchema = z.object({
  blockCount: z.number(),
  blockTarget: z.number(),
})

export const GetLatestBlockNumberSchema = z.object({})
