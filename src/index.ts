#!/usr/bin/env node

import { FastMCP } from '@missionsquad/fastmcp'
import { registerEvmTools } from './tools.js'
import { routeConsoleStdoutToStderr } from './stdio-safe-console.js'

routeConsoleStdoutToStderr()

const server = new FastMCP<undefined>({
  name: 'mcp-evm',
  version: '1.0.0',
})

registerEvmTools(server)

async function main(): Promise<void> {
  await server.start({ transportType: 'stdio' })
}

async function shutdown(exitCode: number): Promise<void> {
  try {
    await server.stop()
  } finally {
    process.exit(exitCode)
  }
}

process.on('SIGINT', () => {
  void shutdown(0)
})

process.on('SIGTERM', () => {
  void shutdown(0)
})

process.on('uncaughtException', () => {
  void shutdown(1)
})

process.on('unhandledRejection', () => {
  void shutdown(1)
})

void main().catch(() => {
  void shutdown(1)
})
