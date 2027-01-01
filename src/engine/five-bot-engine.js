/**
 * Five independent analysis workers inspired by ARBProtocol.
 * Signals only: no worker can submit a swap.
 */
import { getSolUsdcRoundTrip, evaluatePingPong } from "./arb-adapter.js";

const workers = [
  { id: "arb-roundtrip", run: ({ roundTrip }) => ({
    strategy: "arbitrage",
    signal: roundTrip.estimatedReturnBps > 0 ? "REVIEW_OPPORTUNITY" : "NO_EDGE",
    estimatedReturnBps: roundTrip.estimatedReturnBps, executionAllowed: false
  })},
  { id: "pingpong", run: ({ prices }) => evaluatePingPong({
    entryPrice: prices.previous, referencePrice: prices.current, thresholdBps: 25
  })},
  { id: "momentum", run: ({ prices }) => {
    const change = ((prices.current - prices.previous) / prices.previous) * 10_000;
    return { strategy: "momentum", moveBps: Math.round(change),
      signal: change >= 20 ? "UPWARD_MOMENTUM" : change <= -20 ? "DOWNWARD_MOMENTUM" : "NEUTRAL",
      executionAllowed: false };
  }},
  { id: "mean-reversion", run: ({ prices }) => {
    const deviation = ((prices.current - prices.reference) / prices.reference) * 10_000;
    return { strategy: "mean_reversion", deviationBps: Math.round(deviation),
      signal: deviation <= -50 ? "BELOW_REFERENCE" : deviation >= 50 ? "ABOVE_REFERENCE" : "NEAR_REFERENCE",
      executionAllowed: false };
  }},
  { id: "route-risk", run: ({ roundTrip }) => ({
    strategy: "route_risk",
    signal: roundTrip.quotes.forward?.router && roundTrip.quotes.reverse?.router
      ? "ROUTERS_IDENTIFIED" : "ROUTER_DATA_INCOMPLETE",
    forwardRouter: roundTrip.quotes.forward?.router ?? null,
    reverseRouter: roundTrip.quotes.reverse?.router ?? null,
    forwardFeeBps: roundTrip.quotes.forward?.feeBps ?? null,
    reverseFeeBps: roundTrip.quotes.reverse?.feeBps ?? null,
    forwardPriceImpactPct: roundTrip.quotes.forward?.priceImpactPct ?? null,
    reversePriceImpactPct: roundTrip.quotes.reverse?.priceImpactPct ?? null,
    executionAllowed: false
  })}
];

function validatePrices(prices) {
  for (const key of ["previous", "current", "reference"]) {
    if (!Number.isFinite(Number(prices?.[key])) || Number(prices[key]) <= 0) {
      throw new Error(`prices.${key} must be a positive finite number`);
    }
  }
}

export async function analyzeWithFiveBots({ solAmountLamports, prices, slippageBps = 30 }) {
  validatePrices(prices);
  const roundTrip = await getSolUsdcRoundTrip({ solAmountLamports, slippageBps });
  const context = { roundTrip, prices };
  const results = await Promise.all(workers.map(async worker => ({
    bot: worker.id, ...worker.run(context)
  })));
  return {
    engine: "SOL-ARB-adapter", mode: "ANALYSIS_ONLY", botsOnline: results.length,
    executionLocked: true, roundTrip, results,
    disclaimer: "Signals are estimates, not guaranteed profit. No transaction was signed or sent."
  };
}
