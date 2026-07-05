// GenLayer client layer for TrueClaim on Bradbury.
//
// Reads use a wallet-less client against the public RPC. Writes require a
// browser wallet signed by the connected account. Submitting a claim is gated
// on-chain: the sender must be authorized for the brand.

import { createClient, createAccount } from "genlayer-js";
import { testnetBradbury } from "genlayer-js/chains";
import { TransactionStatus } from "genlayer-js/types";
import type { GenLayerClient, GenLayerChain } from "genlayer-js/types";
import type { Brand, Claim, Config } from "./types";

export const CONTRACT_ADDRESS = (
  import.meta.env.VITE_CONTRACT_ADDRESS || ""
).trim();

export const IPFS_GATEWAY = (
  import.meta.env.VITE_IPFS_GATEWAY || "https://ipfs.io/ipfs/"
).trim();

export const EXPLORER = "https://explorer-bradbury.genlayer.com";
export const REPO_URL = "https://github.com/gihakman/trueclaim-adjudicator";

export const explorerAddress = (addr: string) => `${EXPLORER}/address/${addr}`;
export const explorerTx = (hash: string) => `${EXPLORER}/tx/${hash}`;

export function isConfigured(): boolean {
  return /^0x[0-9a-fA-F]{40}$/.test(CONTRACT_ADDRESS);
}

function requireConfigured(): `0x${string}` {
  if (!isConfigured()) {
    throw new Error(
      "Contract address is not configured. Set VITE_CONTRACT_ADDRESS in frontend/.env.local",
    );
  }
  return CONTRACT_ADDRESS as `0x${string}`;
}

let readClient: GenLayerClient<GenLayerChain> | null = null;
function getReadClient(): GenLayerClient<GenLayerChain> {
  if (!readClient) readClient = createClient({ chain: testnetBradbury });
  return readClient;
}

async function read(functionName: string, args: unknown[] = []): Promise<unknown> {
  const address = requireConfigured();
  return getReadClient().readContract({
    address,
    functionName,
    args: args as any,
    jsonSafeReturn: true,
  });
}

// ------------------------------------------------------------------ reads
export async function fetchConfig(): Promise<Config> {
  return normalizeConfig(await read("get_config"));
}

export async function fetchTotal(): Promise<number> {
  return Number((await read("total_claims")) ?? 0);
}

export async function fetchClaims(offset = 0, limit = 50): Promise<Claim[]> {
  return (await read("get_claims", [offset, limit]) as unknown[]).map(normalizeClaim);
}

export async function fetchClaim(id: number): Promise<Claim> {
  return normalizeClaim(await read("get_claim", [id]));
}

export async function fetchBrands(offset = 0, limit = 200): Promise<Brand[]> {
  return (await read("get_brands", [offset, limit]) as unknown[]).map(normalizeBrand);
}

export async function fetchBrand(brandId: string): Promise<Brand> {
  return normalizeBrand(await read("get_brand", [brandId]));
}

export async function isAttestor(addr: string): Promise<boolean> {
  return Boolean(await read("is_attestor", [addr]));
}

export async function isAuthorized(brandId: string, wallet: string): Promise<boolean> {
  return Boolean(await read("is_authorized", [brandId, wallet]));
}

// --------------------------------------------------------------- wallet
export interface Wallet {
  address: `0x${string}`;
  client: GenLayerClient<GenLayerChain>;
}

export async function connectWallet(): Promise<Wallet> {
  if (!window.ethereum) {
    throw new Error(
      "No wallet found. Install MetaMask (with the GenLayer snap) to send transactions.",
    );
  }
  const accounts: string[] = await window.ethereum.request({
    method: "eth_requestAccounts",
  });
  if (!accounts || accounts.length === 0) {
    throw new Error("No account authorized in the wallet.");
  }
  const address = accounts[0] as `0x${string}`;
  const client = createClient({
    chain: testnetBradbury,
    account: address,
    provider: window.ethereum,
  });
  await client.connect("testnetBradbury");
  return { address, client };
}

export function clientFromKey(privateKey: `0x${string}`): Wallet {
  const account = createAccount(privateKey);
  const client = createClient({ chain: testnetBradbury, account });
  return { address: account.address as `0x${string}`, client };
}

// --------------------------------------------------------------- writes
async function writeAndWait(
  wallet: Wallet,
  functionName: string,
  args: unknown[],
): Promise<string> {
  const address = requireConfigured();
  const tx = await wallet.client.writeContract({
    address,
    functionName,
    args: args as any,
    value: 0n,
  });
  await wallet.client.waitForTransactionReceipt({
    hash: tx,
    status: TransactionStatus.ACCEPTED,
    retries: 400,
    interval: 5000,
  });
  return tx as string;
}

export const submitClaim = (
  wallet: Wallet,
  brandId: string,
  claimText: string,
  evidenceCids: string[],
) => writeAndWait(wallet, "submit_claim", [brandId, claimText, evidenceCids]);

export const challengeClaim = (
  wallet: Wallet,
  claimId: number,
  extraCids: string[],
) => writeAndWait(wallet, "challenge_claim", [claimId, extraCids]);

export const registerBrand = (
  wallet: Wallet,
  brandId: string,
  name: string,
  domain: string,
) => writeAndWait(wallet, "register_brand", [brandId, name, domain]);

export const authorizeWallet = (wallet: Wallet, brandId: string, addr: string) =>
  writeAndWait(wallet, "authorize_wallet", [brandId, addr]);

export const revokeWallet = (wallet: Wallet, brandId: string, addr: string) =>
  writeAndWait(wallet, "revoke_wallet", [brandId, addr]);

export const setBrandActive = (wallet: Wallet, brandId: string, active: boolean) =>
  writeAndWait(wallet, "set_brand_active", [brandId, active]);

export const addAttestor = (wallet: Wallet, addr: string) =>
  writeAndWait(wallet, "add_attestor", [addr]);

// --------------------------------------------------------------- helpers
function toStr(v: unknown): string {
  return v == null ? "" : String(v);
}

function normalizeClaim(raw: unknown): Claim {
  const r = raw as Record<string, unknown>;
  return {
    id: Number(r.id ?? 0),
    claimant: toStr(r.claimant),
    brand_id: toStr(r.brand_id),
    brand_name: toStr(r.brand_name),
    claim_text: toStr(r.claim_text),
    evidence_cids: Array.isArray(r.evidence_cids)
      ? (r.evidence_cids as unknown[]).map(toStr)
      : [],
    status: toStr(r.status),
    verdict_bin: Number(r.verdict_bin ?? 0),
    verdict_label: toStr(r.verdict_label),
    score: Number(r.score ?? 0),
    verified: Boolean(r.verified),
    rationale: toStr(r.rationale),
    created_at: toStr(r.created_at),
    updated_at: toStr(r.updated_at),
    appeals: Number(r.appeals ?? 0),
  };
}

function normalizeBrand(raw: unknown): Brand {
  const r = raw as Record<string, unknown>;
  return {
    brand_id: toStr(r.brand_id),
    name: toStr(r.name),
    domain: toStr(r.domain),
    authorized: Array.isArray(r.authorized)
      ? (r.authorized as unknown[]).map(toStr)
      : [],
    registered_by: toStr(r.registered_by),
    created_at: toStr(r.created_at),
    active: Boolean(r.active),
  };
}

function normalizeConfig(raw: unknown): Config {
  const r = raw as Record<string, unknown>;
  return {
    owner: toStr(r.owner),
    ipfs_gateway: toStr(r.ipfs_gateway),
    total_claims: Number(r.total_claims ?? 0),
    total_brands: Number(r.total_brands ?? 0),
    bin_labels: Array.isArray(r.bin_labels)
      ? (r.bin_labels as unknown[]).map(toStr)
      : [],
    verified_min_bin: Number(r.verified_min_bin ?? 3),
  };
}
