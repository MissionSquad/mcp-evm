# Chain-Specific RPC Methods and Considerations

This document describes chain-specific behaviors, limitations, and additional RPC methods
that could be exposed as MCP tools for each supported chain. All information is verified
against official documentation for each chain's JSON-RPC API.

---

## Ethereum

**RPC Reference:** [Ethereum JSON-RPC Specification](https://ethereum.github.io/execution-apis/api-documentation/)

### Current Tool Compatibility

All tools in this MCP server are fully compatible with Ethereum mainnet. Ethereum is the
reference implementation; all tool behaviors match standard Ethereum JSON-RPC semantics.

### Additional Methods Worth Exposing

| Method | Description | Why |
|---|---|---|
| `eth_getBalance` | Get account ETH balance at a block | Common query for wallet/address analysis. |
| `eth_getCode` | Get contract bytecode | Useful for determining if an address is a contract. |
| `eth_getStorageAt` | Read raw storage slot | Advanced debugging and state inspection. |
| `eth_getProof` | Get Merkle proof for account/storage | Useful for verifying state without trusting the RPC provider. |
| `eth_getLogs` | Get logs matching a filter | Event-driven analysis, token transfer tracking. |
| `eth_getBlockReceipts` | Get all receipts for a block | Batch receipt retrieval is more efficient than per-transaction. |
| `eth_createAccessList` | Simulate and return an access list | Gas optimization for transactions. |
| `trace_transaction` | Get execution trace (Parity/OpenEthereum format) | Alternative trace format supported by some providers. |
| `trace_block` | Get all traces in a block | Bulk trace analysis. |

---

## Base (Coinbase L2)

**RPC Reference:** [OP Stack Execution Engine Spec](https://specs.optimism.io/protocol/exec-engine.html),
[Base Docs](https://docs.base.org)

Base is built on the OP Stack (Optimism) and runs `op-geth`, a minimal fork of `go-ethereum`.
It exposes the standard Ethereum JSON-RPC interface with near-complete compatibility.

### Current Tool Compatibility

| Tool | Status | Notes |
|---|---|---|
| `evm_decode_function_call` | Full | Local ABI decoding, no RPC dependency. |
| `evm_decode_function_call_v2` | Full | Uses `eth_getCode` (supported). |
| `evm_contract_info` | Full | Uses `eth_getCode`, `eth_getStorageAt` (both supported). |
| `evm_get_block` | Full | Uses `eth_getBlockByNumber`. Blocks include L2-specific fields. |
| `evm_get_slim_block` | Full | |
| `evm_get_slim_block_by_hash` | Full | |
| `evm_get_full_block` | Full | Uses `eth_getTransactionReceipt`. Receipts include extra L1 fee fields. |
| `evm_get_transaction` | Full | Includes deposit tx type `0x7E` for L1-to-L2 deposits. |
| `evm_get_transaction_receipt` | Full | Receipts include `l1Fee`, `l1GasPrice`, `l1GasUsed`, and post-Ecotone fields. |
| `evm_get_internal_transaction` | Provider-dependent | Uses `debug_traceTransaction`. Not all providers expose `debug_*`. |
| `evm_get_internal_transactions_by_block` | Provider-dependent | Uses `debug_traceBlockByNumber`. Same provider dependency. |
| `evm_get_fee_history` | Full | Uses `eth_feeHistory`. |
| `evm_get_latest_block_number` | Full | Uses `eth_blockNumber`. Returns L2 block number. |

### Key Behavioral Differences

- **Block timing:** 2-second blocks (vs Ethereum's ~12s). `blockNumber` increments ~6x faster.
- **No uncles:** Uncle-related data always returns `null` / `0x0`.
- **No public mempool:** Pending transaction tools have limited utility.
- **Block tag semantics differ:**
  - `latest` = unsafe head (sequencer-produced, not yet posted to L1).
  - `safe` = batch data posted to L1 but L1 block not finalized.
  - `finalized` = derived from a finalized L1 block.
- **Two-component gas fees:** L2 execution fee + L1 data fee. `eth_estimateGas` returns only L2 gas.
  Use the `GasPriceOracle` predeployed contract at `0x420000000000000000000000000000000000000F` to estimate total fees.
- **Transaction receipts** include extra L1 fee fields:
  - `l1Fee` (wei), `l1GasPrice`, `l1GasUsed` (pre-Fjord)
  - `l1BaseFeeScalar`, `l1BlobBaseFee`, `l1BlobBaseFeeScalar` (post-Ecotone)
- **Deposit transactions** (type `0x7E`): L1-initiated transactions with no signature fields.

### Additional Methods Worth Exposing

| Method | Description | Why |
|---|---|---|
| `eth_getBalance` | Get account ETH balance | Same as Ethereum; ETH is the native currency on Base. |
| `eth_getLogs` | Get logs matching a filter | Event tracking, token transfers. |
| `eth_getBlockReceipts` | Get all receipts for a block | Includes L1 fee data for all transactions. |
| `optimism_outputAtBlock` | Get L2 output root at block | Useful for verifying L2 state against L1. Requires op-node access (not available on public RPCs). |
| `optimism_syncStatus` | Get L2 sync status | Shows unsafe/safe/finalized heads. Requires op-node access. |

### Methods NOT Available on Base

| Method | Reason |
|---|---|
| `eth_mining` / `eth_hashrate` / `eth_getWork` / `eth_submitWork` | No PoW mining on L2. |
| `txpool_*` | No public mempool; sequencer-only. |

---

## Hedera

**RPC Reference:** [Hiero JSON-RPC Relay API](https://github.com/hiero-ledger/hiero-json-rpc-relay/blob/main/docs/rpc-api.md),
[Hedera Docs](https://docs.hedera.com/hedera/core-concepts/smart-contracts/json-rpc-relay)

Hedera provides EVM compatibility through the Hiero JSON-RPC Relay, which translates
Ethereum JSON-RPC calls into Hedera Mirror Node and Consensus Node operations. The relay
is not a full Ethereum node; it serves read data from the Mirror Node and submits
transactions to the Consensus Node.

### Current Tool Compatibility

| Tool | Status | Notes |
|---|---|---|
| `evm_decode_function_call` | Full | Local ABI decoding, no RPC dependency. |
| `evm_decode_function_call_v2` | Full | Uses `eth_getCode` (supported via Mirror Node). |
| `evm_contract_info` | Full | Uses `eth_getCode`, `eth_getStorageAt` (both supported via Mirror Node). |
| `evm_get_block` | Full | Uses `eth_getBlockByNumber` (supported via Mirror Node). |
| `evm_get_slim_block` | Full | |
| `evm_get_slim_block_by_hash` | Full | |
| `evm_get_full_block` | Full | Uses `eth_getTransactionReceipt` (supported via Mirror Node). |
| `evm_get_transaction` | Full | Uses `eth_getTransactionByHash` (supported via Mirror Node). |
| `evm_get_transaction_receipt` | Full | Supported via Mirror Node. |
| `evm_get_internal_transaction` | Conditional | Uses `debug_traceTransaction`. Requires `DEBUG_API_ENABLED=true` on the relay. Only CallTracer and OpcodeLogger tracers are supported. |
| `evm_get_internal_transactions_by_block` | Conditional | Uses `debug_traceBlockByNumber`. Requires `DEBUG_API_ENABLED=true`. Only CallTracer and PrestateTracer are supported. |
| `evm_get_fee_history` | Full | Uses `eth_feeHistory` (supported via Mirror Node). Returns Hedera-specific gas pricing. |
| `evm_get_latest_block_number` | Full | Uses `eth_blockNumber` (supported via Mirror Node). |

### Key Behavioral Differences

- **Gas model:** No client-settable gas prices. Hedera uses a published fee schedule; all clients pay identical rates. `eth_maxPriorityFeePerGas` always returns `0x0`.
- **No mining:** `eth_mining` returns `false`, `eth_hashrate` returns `0x0`.
- **Always synced:** `eth_syncing` always returns `false`.
- **No uncles:** Uncle-related methods return `null` / `0x0`.
- **No account management:** `eth_accounts` returns `[]`. `eth_sendTransaction`, `eth_sign`, `eth_signTransaction` are unsupported. All transactions must be pre-signed via `eth_sendRawTransaction`.
- **Data served from Mirror Node:** Most read operations have a slight delay between consensus finality and data availability.
- **Balance is in HBAR:** `eth_getBalance` returns HBAR balance converted to wei-equivalent (1 HBAR = 10^18 weibars).
- **Filter state is ephemeral:** Stored in LRU cache or Redis, not persistent blockchain state. Lost on relay restart.
- **Debug methods require explicit opt-in:** `DEBUG_API_ENABLED=true` must be set on the JSON-RPC Relay. Only a subset of tracers are supported.

### Methods NOT Supported on Hedera (Return -32601)

| Method | Reason |
|---|---|
| `eth_blobBaseFee` | EIP-4844 blob transactions not supported. |
| `eth_coinbase` | No traditional coinbase concept. |
| `eth_createAccessList` | Not supported. |
| `eth_getProof` | Merkle proofs not supported (Hedera uses a different state structure). |
| `eth_getWork` | Mining not applicable. |
| `eth_protocolVersion` | Not supported. |
| `eth_sendTransaction` | No account management (relay does not hold keys). |
| `eth_sign` / `eth_signTransaction` / `eth_signTypedData` | No account management. |
| `eth_submitHashrate` | Mining not applicable. |
| `net_peerCount` | Relay does not maintain peer connections. |

### Additional Methods Worth Exposing

| Method | Description | Why |
|---|---|---|
| `eth_getBalance` | Get HBAR balance (in wei-equivalent) | Common query; note that the returned value represents HBAR, not ETH. |
| `eth_getLogs` | Get logs matching a filter | Event tracking. Subject to Mirror Node query limits. |
| `eth_getBlockReceipts` | Get all receipts in a block | Supported via Mirror Node. Efficient batch retrieval. |
| `eth_chainId` | Get chain ID | Useful to programmatically verify which Hedera network (mainnet=295, testnet=296, previewnet=297). |

### Hedera-Specific Considerations for Future Tools

| Concept | Detail |
|---|---|
| **Native account IDs** | Hedera accounts have native IDs (e.g., `0.0.xxxxx`) alongside EVM addresses. The relay translates between them, but native account operations are not available through the JSON-RPC interface. |
| **HTS (Hedera Token Service)** | Hedera has a native token service distinct from ERC-20/721. Some HTS tokens are accessible via EVM precompiles, but full HTS operations require the native Hedera SDK. |
| **Consensus Timestamps** | Hedera assigns consensus timestamps to transactions rather than using block-based ordering. The relay maps these to block numbers, but the native timestamp granularity is sub-second. |
| **File Service** | Large contract deployments may use Hedera's File Service for chunked uploads. This is handled transparently by the relay for `eth_sendRawTransaction`. |
| **Mirror Node REST API** | For advanced queries (account history, token associations, scheduled transactions), the Mirror Node REST API provides richer data than JSON-RPC. This is outside the scope of EVM RPC tools. |

---

## Adding New Chains

To add support for a new EVM-compatible chain:

1. Add a `ChainDefinition` entry in `src/chains.ts` with the chain's `id`, `name`, `chainId`, and `rpcUrlEnvVar`.
2. Add the corresponding env var to the `EnvSchema` in `src/config.ts`.
3. Update `.env.example` with the new env var.
4. Add a section to this document covering:
   - RPC documentation reference URL.
   - Tool compatibility matrix (verified, not assumed).
   - Key behavioral differences from Ethereum.
   - Unsupported methods.
   - Additional methods worth exposing.
5. Verify each tool works against the new chain's RPC endpoint before declaring support.
