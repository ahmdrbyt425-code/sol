import bs58 from "bs58";
import { Keypair, VersionedTransaction } from "@solana/web3.js";
import { config } from "./config.js";

const BASE_URL = "https://api.jup.ag";

function headers(extra = {}) {
  if (!config.jupiterApiKey) {
    throw new Error("JUPITER_API_KEY is not configured");
  }
  return { "x-api-key": config.jupiterApiKey, ...extra };
}

async function request(path, options = {}) {
  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: headers(options.headers)
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.error ?? payload.message ?? `Jupiter HTTP ${response.status}`);
    error.status = response.status;
    error.details = payload;
    throw error;
  }
  return payload;
}

export function getWallet() {
  if (!config.privateKey) throw new Error("SOLANA_PRIVATE_KEY is not configured");
  const secret = bs58.decode(config.privateKey);
  return Keypair.fromSecretKey(secret);
}

export async function getQuote({ inputMint, outputMint, amount, slippageBps }) {
  const params = new URLSearchParams({
    inputMint,
    outputMint,
    amount: String(amount),
    swapMode: "ExactIn",
    slippageBps: String(slippageBps)
  });
  // No taker is supplied: Jupiter returns a quote without building a transaction.
  return request(`/swap/v2/order?${params.toString()}`);
}

export async function getOrder({ inputMint, outputMint, amount, slippageBps }) {
  const wallet = getWallet();
  const params = new URLSearchParams({
    inputMint,
    outputMint,
    amount: String(amount),
    taker: wallet.publicKey.toBase58(),
    swapMode: "ExactIn",
    slippageBps: String(slippageBps),
    // Explicitly request v0 while this implementation uses web3.js v1.
    // Upgrade to a v1-capable SDK before requesting transaction v1.
    maxSupportedTransactionVersion: "0"
  });
  return request(`/swap/v2/order?${params.toString()}`);
}

export async function signAndExecute(order) {
  if (!order?.transaction || !order?.requestId) {
    throw new Error("Jupiter order did not include a signable transaction and requestId");
  }
  const wallet = getWallet();
  const transaction = VersionedTransaction.deserialize(
    Buffer.from(order.transaction, "base64")
  );
  transaction.sign([wallet]);
  const signedTransaction = Buffer.from(transaction.serialize()).toString("base64");

  return request("/swap/v2/execute", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ signedTransaction, requestId: order.requestId })
  });
}
