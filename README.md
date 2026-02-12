# @missionsquad/mcp-evm

MCP server for Ethereum Virtual Machine (EVM) RPC APIs, powered by `evmdecoder`.

This server exposes curated EVM read/decoding tools for LLM clients while keeping RPC endpoints hidden from tool schemas. It supports multiple EVM-compatible blockchains through a single tool surface with a `chain` parameter.

## Features

- FastMCP stdio server (`mcp-evm`)
- **Multi-chain support** -- Ethereum, Base (OP Stack L2), and Hedera out of the box
- Each chain uses a **separate EvmDecoder instance** keyed by RPC URL
- Chains are configurable via `EVM_CHAINS` env var or auto-detected from `*_RPC_URL` env vars
- Hidden per-request RPC URL support via `context.extraArgs.rpcUrl`
- Fallback RPC URL via `EVM_RPC_URL`
- Per-RPC decoder instance pooling with LRU eviction
- Curated tool surface (13 tools) to avoid oversized payloads
- Timestamp normalization to human-readable UTC text before returning results
- Type-safe schemas with strict TypeScript
- CI build/test and npm publish GitHub Actions

## Supported Chains

| Chain | Chain ID | Env Var | Default RPC |
|---|---|---|---|
| Ethereum | 1 | `ETHEREUM_RPC_URL` | -- |
| Base (Coinbase L2) | 8453 | `BASE_RPC_URL` | -- |
| Hedera | 295 | `HEDERA_RPC_URL` | -- |

Every tool accepts an optional `chain` parameter (default: first enabled chain, typically `ethereum`).
Each chain uses a separate `EvmDecoder` instance keyed by its RPC URL.

For chain-specific behavioral differences, unsupported methods, and additional methods that
could be exposed, see [`CHAIN_SPECIFIC_METHODS.md`](CHAIN_SPECIFIC_METHODS.md).

## Tool Surface

The server currently exposes these tools (each accepts an optional `chain` parameter when
multiple chains are enabled):

- `evm_decode_function_call`
- `evm_decode_function_call_v2`
- `evm_contract_info`
- `evm_get_block`
- `evm_get_slim_block`
- `evm_get_slim_block_by_hash`
- `evm_get_full_block`
- `evm_get_transaction`
- `evm_get_transaction_receipt`
- `evm_get_internal_transaction`
- `evm_get_internal_transactions_by_block`
- `evm_get_fee_history`
- `evm_get_latest_block_number`

Notes:

- `initialize` is not exposed as a tool; decoder initialization is internal.
- High-volume/batch tools and raw processing utilities are intentionally not exposed.
- `evm_get_internal_transaction` and `evm_get_internal_transactions_by_block` use `debug_*`
  RPC methods which are provider-dependent on Base and require `DEBUG_API_ENABLED=true` on Hedera.

## Sample Data

Sample payloads for a subset of tools are available in [`sample-data/`](sample-data/).  
Not every tool currently has sample data.

Available samples:

- `evm_contract_info`: [`sample-data/evm_contract_info.json`](sample-data/evm_contract_info.json)
- `evm_decode_function_call`: [`sample-data/evm_decode_function_call.json`](sample-data/evm_decode_function_call.json)
- `evm_decode_function_call_v2`: [`sample-data/evm_decode_function_call_v2.json`](sample-data/evm_decode_function_call_v2.json)
- `evm_get_block`:
  - decoded: [`sample-data/evm_get_block(decode).json`](sample-data/evm_get_block%28decode%29.json)
  - raw: [`sample-data/evm_get_block(raw).json`](sample-data/evm_get_block%28raw%29.json)
- `evm_get_slim_block`: [`sample-data/evm_get_slim_block.json`](sample-data/evm_get_slim_block.json)
- `evm_get_transaction`: [`sample-data/evm_get_transaction.json`](sample-data/evm_get_transaction.json)
- `evm_get_transaction_receipt`: [`sample-data/evm_get_transaction_receipt.json`](sample-data/evm_get_transaction_receipt.json)
- `evm_get_internal_transaction`: [`sample-data/evm_get_internal_transaction.json`](sample-data/evm_get_internal_transaction.json)
- `evm_get_fee_history`: [`sample-data/get_fee_history.json`](sample-data/get_fee_history.json)

## Requirements

- Node.js `>=20`
- Yarn (project scripts use Yarn)

## Installation

### Local Development

```bash
yarn install --frozen-lockfile
yarn build
yarn start
```

### As a CLI (after install/publish)

```bash
mcp-evm
```

The server runs over stdio transport.

## RPC URL Resolution

Each tool call resolves RPC URL in this order:

1. Hidden extra argument: `rpcUrl` (per-request override, highest priority)
2. Chain-specific env var (e.g. `BASE_RPC_URL` for chain `base`)
3. Legacy fallback: `EVM_RPC_URL`

If none are present, the tool throws a user-facing error.

Important: `rpcUrl` is intentionally not part of public tool schemas.

## Configuration

Copy `.env.example` to `.env` and set values as needed.

### Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `EVM_RPC_URL` | No | unset | Legacy fallback RPC URL (also seeds `ethereum` when `ETHEREUM_RPC_URL` is absent) |
| `EVM_CHAINS` | No | auto-detect | Comma-separated list of chains to enable (e.g. `ethereum,base,hedera`) |
| `ETHEREUM_RPC_URL` | No | unset | RPC URL for Ethereum |
| `BASE_RPC_URL` | No | unset | RPC URL for Base |
| `HEDERA_RPC_URL` | No | unset | RPC URL for Hedera |
| `EVM_ABI_DIRECTORY` | No | `../abis` relative to built files | |
| `EVM_HTTP_TIMEOUT_MS` | No | `60000` | |
| `EVM_HTTP_VALIDATE_CERTIFICATE` | No | `false` | |
| `EVM_HTTP_KEEP_ALIVE` | No | `true` | |
| `EVM_HTTP_MAX_SOCKETS` | No | `256` | |
| `EVM_HTTP_MAX_RETRIES` | No | `10` | |
| `EVM_HTTP_MAX_BATCH_SPLITS` | No | `15` | |
| `EVM_CLIENT_MAX_BATCH_SIZE` | No | `100` | |
| `EVM_CLIENT_MAX_BATCH_TIME` | No | `0` | |
| `EVM_CLIENT_INDIVIDUAL_RECEIPTS` | No | `true` | |
| `EVM_CLIENT_MAX_RETRY_TIME` | No | `10000` | |
| `EVM_CLIENT_TRACER_TIMEOUT` | No | `100` | |
| `EVM_CONTRACT_INFO_MAX_CACHE_ENTRIES` | No | `25000` | |
| `EVM_EXPERIMENTAL` | No | `false` | |
| `EVM_DECODER_POOL_MAX_ENTRIES` | No | `25` | |

### Chain Auto-Detection

When `EVM_CHAINS` is not set, enabled chains are auto-detected:

1. Any chain whose `*_RPC_URL` env var is set gets enabled.
2. If only `EVM_RPC_URL` is set (legacy), `ethereum` is enabled.
3. If nothing is configured, `ethereum` is enabled by default.

### ABI Directory Behavior

- If `EVM_ABI_DIRECTORY` exists, it is used for ABI discovery.
- If configured/default ABI directory does not exist, the server falls back cleanly and continues with built-in anonymous signature support from `evmdecoder`.
- `abis.zip` is committed and published, and is automatically extracted into `./abis` during package install via `postinstall`.
- Manual extraction is also available:

```bash
yarn extract:abis
```

## Tool Reference

All tools accept an optional `chain?: string` parameter when multiple chains are enabled.
If omitted, the default chain (first in `EVM_CHAINS` or first auto-detected) is used.

### `evm_decode_function_call`
Decode EVM function input.

Parameters:
- `input: string`
- `address?: string`
- `chain?: string`

Sample:
- [`sample-data/evm_decode_function_call.json`](sample-data/evm_decode_function_call.json)

### `evm_decode_function_call_v2`
Decode function input and include contract info.

Parameters:
- `input: string`
- `address?: string`

Sample:
- [`sample-data/evm_decode_function_call_v2.json`](sample-data/evm_decode_function_call_v2.json)

### `evm_contract_info`
Classify/inspect a contract address.

Parameters:
- `address: string`

Sample:
- [`sample-data/evm_contract_info.json`](sample-data/evm_contract_info.json)

### `evm_get_block`
Get block with decoded transactions by default.

Parameters:
- `blockNumber: number`
- `decode?: boolean` (default `true`)

Samples:
- decoded: [`sample-data/evm_get_block(decode).json`](sample-data/evm_get_block%28decode%29.json)
- raw: [`sample-data/evm_get_block(raw).json`](sample-data/evm_get_block%28raw%29.json)

### `evm_get_slim_block`
Get slim block.

Parameters:
- `blockNumber: number`
- `raw?: boolean` (default `true`)

Sample:
- [`sample-data/evm_get_slim_block.json`](sample-data/evm_get_slim_block.json)

### `evm_get_slim_block_by_hash`
Get slim block by hash.

Parameters:
- `hash: string`
- `raw?: boolean` (default `true`)

### `evm_get_full_block`
Get full block with receipts.

Parameters:
- `blockNumber: number`
- `decode?: boolean` (default `true`)

### `evm_get_transaction`
Get transaction by hash.

Parameters:
- `hash: string`
- `decode?: boolean` (default `true`)

Sample:
- [`sample-data/evm_get_transaction.json`](sample-data/evm_get_transaction.json)

### `evm_get_transaction_receipt`
Get transaction receipt.

Parameters:
- `hash: string`
- `decode?: boolean` (default `true`)

Sample:
- [`sample-data/evm_get_transaction_receipt.json`](sample-data/evm_get_transaction_receipt.json)

### `evm_get_internal_transaction`
Get internal trace for one transaction.

Parameters:
- `hash: string`
- `decode?: boolean` (default `true`)

Sample:
- [`sample-data/evm_get_internal_transaction.json`](sample-data/evm_get_internal_transaction.json)

### `evm_get_internal_transactions_by_block`
Get internal traces by block number.

Parameters:
- `blockNumber: number`
- `decode?: boolean` (default `true`)

### `evm_get_fee_history`
Get fee history.

Parameters:
- `blockCount: number`
- `blockTarget: number`

Sample:
- [`sample-data/get_fee_history.json`](sample-data/get_fee_history.json)

### `evm_get_latest_block_number`
Get latest block number.

Parameters:
- none

## Timestamp Normalization

Before returning tool results, any field named `timestamp` is normalized recursively to human-readable UTC text:

- Supports numeric epoch seconds
- Supports numeric epoch milliseconds
- Supports numeric strings and hex strings (for example `0x...`)
- Output format: `YYYY-MM-DD HH:mm:ss.sss UTC`

All non-`timestamp` fields are returned unchanged.

## Response Format

Tool handlers return deterministic JSON text (stringified payload). In MCP responses, this appears as text content and should be parsed by clients that need structured access.

Response normalization also applies two token-optimization/enrichment rules:

- If a formatted transaction includes decoded `call`, the raw `input` field is removed.
- If decoded transactions/logs are missing `call`/`event`, the server attempts to enrich them before returning.

## Usage Examples

### JSON-RPC `tools/call` with hidden RPC URL

```json
{
  "method": "tools/call",
  "params": {
    "name": "evm_get_block",
    "arguments": {
      "blockNumber": 19000000,
      "decode": true,
      "rpcUrl": "https://mainnet.infura.io/v3/<key>"
    }
  }
}
```

### JSON-RPC `tools/call` targeting a specific chain

```json
{
  "method": "tools/call",
  "params": {
    "name": "evm_get_latest_block_number",
    "arguments": {
      "chain": "base"
    }
  }
}
```

### JSON-RPC `tools/call` using default chain (no `chain` arg)

```json
{
  "method": "tools/call",
  "params": {
    "name": "evm_get_latest_block_number",
    "arguments": {}
  }
}
```

### FastMCP-style client call

```ts
// Ethereum (default chain)
await client.callTool('evm_get_transaction', {
  hash: '0x...',
  decode: true,
  rpcUrl: 'https://mainnet.infura.io/v3/<key>',
})

// Base chain
await client.callTool('evm_get_transaction', {
  hash: '0x...',
  decode: true,
  chain: 'base',
})

// Hedera
await client.callTool('evm_get_latest_block_number', {
  chain: 'hedera',
})
```

## Development

### Scripts

- `yarn build` - clean + compile TypeScript + make CLI executable
- `yarn start` - run built server
- `yarn dev` - watch compile and run
- `yarn inspect` - inspect MCP server with FastMCP inspector
- `yarn test` - run unit tests
- `yarn test:watch` - run tests in watch mode
- `yarn test:coverage` - run tests with V8 coverage report
- `yarn format` - check Prettier formatting
- `yarn format:write` - apply formatting

### Coverage

```bash
yarn test:coverage
```

Vitest writes a coverage report under `coverage/`.

## CI/CD

Workflows are in `.github/workflows/`:

- `build.yaml`: build + test on pull requests
- `publish.yaml`: build + test + publish to npm on `main` pushes (ignoring markdown-only changes)

Publish job requires repository secret:

- `NPM_TOKEN` (used as `NODE_AUTH_TOKEN`)

## npm Publishing

Package is configured for scoped public publish:

- name: `@missionsquad/mcp-evm`
- `publishConfig.access`: `public`
- `prepublishOnly`: runs tests and build before publish

Manual publish (if needed):

```bash
npm publish --access public
```

## Troubleshooting

### `RPC URL is required for chain "..."...`
Provide hidden `rpcUrl` in tool arguments, set the chain-specific `*_RPC_URL` env var, or set `EVM_RPC_URL`.

### `Chain "..." is not enabled...`
Add the chain to `EVM_CHAINS` or set its `*_RPC_URL` env var so it auto-detects.

### ABI directory not found
If you want local ABI matching, set `EVM_ABI_DIRECTORY` to an existing folder or run `yarn extract:abis`.

### Large responses
Use slim/single-item tools and keep decode flags intentional. `evm_get_pending_transactions` defaults to `decode: false` for this reason.

## About Mission Squad

[Mission Squad](https://missionsquad.ai) provides a platform for building and running AI agents with production-ready tooling, including MCP server integrations like this one.  
You can configure MCP servers, connect external systems, and create specialized agents quickly without rebuilding core infrastructure each time.

## License

MIT
