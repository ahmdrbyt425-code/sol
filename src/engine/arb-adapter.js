/**
 * ARBProtocol strategy concepts adapted for SOL.
 * Upstream used deprecated Jupiter V4; this adapter uses Jupiter Swap API v2.
 * Analysis only: this module never signs or submits transactions.
 */
import { getQuote } from "../jupiter.js";
import { config } from "../config.js";

const asPositiveBigInt = (value, label) => {
  if (!/^\d+$/.test(String(value ?? "")) || BigInt(value) <= 0n) {
    throw new Error(`${label} must be a positive integer in base units`);
  }
  return BigInt(value);
};

function outputAmount(quote) {
  const value = quote?.outAmount ?? quote?.outputAmount ?? quote?.outAmountResult;
  if (!/^\d+$/.test(String(value ?? "")) || BigInt(value) <= 0n) {
    throw new Error("Jupiter quote did not contain a valid output amount");
  }
  return BigInt(value);
}

export async function getSolUsdcRoundTrip({ solAmountLamports, slippageBps = 30 }) {
  const input = asPositiveBigInt(solAmountLamports, "solAmountLamports");
  if (!Number.isInteger(slippageBps) || slippageBps < 1 || slippageBps > config.maxSlippageBps) {
    throw new Error("Slippage exceeds the configured safety limit");
  }
  const forward = await getQuote({ inputMint: config.solMint, outputMint: config.usdcMint, amount: input.toString(), slippageBps });
  const usdcOut = outputAmount(forward);
  const reverse = await getQuote({ inputMint: config.usdcMint, outputMint: config.solMint, amount: usdcOut.toString(), slippageBps });
  const solOut = outputAmount(reverse);
  const delta = solOut - input;
  return {
    inputSolLamports: input.toString(),
    intermediateUsdcBaseUnits: usdcOut.toString(),
    estimatedReturnSolLamports: solOut.toString(),
    estimatedDeltaLamports: delta.toString(),
    estimatedReturnBps: Number((delta * 10_000n) / input),
    profitableBeforeNetworkCosts: delta > 0n,
    networkAndPriorityFeesIncluded: false,
    quotes: { forward, reverse }
  };
}

export function evaluatePingPong({ entryPrice, referencePrice, thresholdBps = 25 }) {
  const entry = Number(entryPrice), reference = Number(referencePrice);
  if (!Number.isFinite(entry) || !Number.isFinite(reference) || entry <= 0 || reference <= 0) {
    throw new Error("PingPong prices must be positive finite numbers");
  }
  const moveBps = Math.round(((reference - entry) / entry) * 10_000);
  return {
    strategy: "pingpong", moveBps, thresholdBps,
    signal: moveBps >= thresholdBps ? "SELL_CANDIDATE" : moveBps <= -thresholdBps ? "BUY_CANDIDATE" : "WAIT",
    executionAllowed: false
  };
}
