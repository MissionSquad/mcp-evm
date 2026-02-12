#!/usr/bin/env node

import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import AdmZip from 'adm-zip'

function getErrorMessage(error) {
  if (error instanceof Error) {
    return error.message
  }

  return String(error)
}

function hasFiles(path) {
  try {
    return readdirSync(path).length > 0
  } catch {
    return false
  }
}

function main() {
  const currentDir = dirname(fileURLToPath(import.meta.url))
  const packageRoot = resolve(currentDir, '..')
  const zipPath = resolve(packageRoot, 'abis.zip')
  const abiDirectory = resolve(packageRoot, 'abis')

  if (!existsSync(zipPath)) {
    console.log('[mcp-evm] abis.zip not found; skipping ABI extraction.')
    return
  }

  if (hasFiles(abiDirectory)) {
    console.log('[mcp-evm] ABI directory already populated; skipping extraction.')
    return
  }

  try {
    const zip = new AdmZip(zipPath)
    const entries = zip.getEntries()

    if (entries.length === 0) {
      console.log('[mcp-evm] abis.zip is empty; skipping extraction.')
      return
    }

    mkdirSync(packageRoot, { recursive: true })
    zip.extractAllTo(packageRoot, true)

    if (!hasFiles(abiDirectory)) {
      throw new Error('ABI extraction completed but ./abis is empty or missing.')
    }

    console.log(`[mcp-evm] Extracted ABI archive (${entries.length} entries).`)
  } catch (error) {
    console.error(`[mcp-evm] Failed to extract ABIs: ${getErrorMessage(error)}`)
    process.exitCode = 1
  }
}

main()
