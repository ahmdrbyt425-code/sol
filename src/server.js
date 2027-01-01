import express from "express";
import helmet from "helmet";
import { config, liveTradingReadiness } from "./config.js";
import { getQuote, getOrder, signAndExecute, getWallet } from "./jupiter.js";
import { analyzeWithFiveBots } from "./engine/five-bot-engine.js";

const app = express();
app.use(helmet());
app.use(express.json({ limit: "32kb" }));

const SOL_USDC = new Set([
  `${config.solMint}:${config.usdcMint}`,
  `${config.usdcMint}:${config.solMint}`
]);

function requireAdmin(req, res, next) {
  const supplied = req.header("x-admin-token");
  if (!config.adminApiToken || supplied !== config.adminApiToken) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

function validateSwap(body) {
  const { inputMint, outputMint, amount } = body ?? {};
  if (typeof inputMint !== "string" || typeof outputMint !== "string") {
    throw new Error("inputMint and outputMint are required");
  }
  if (!SOL_USDC.has(`${inputMint}:${outputMint}`)) {
    throw new Error("Only the configured SOL/USDC pair is enabled in this initial build");
  }
  if (!/^\d+$/.test(String(amount ?? "")) || BigInt(amount) <= 0n) {
    throw new Error("amount must be a positive integer in the input token's smallest unit");
  }
  if (BigInt(amount) > config.maxSwapInputAmount) {
    throw new Error("Requested amount exceeds MAX_SWAP_INPUT_AMOUNT");
  }
  const slippageBps = Number(body.slippageBps ?? config.maxSlippageBps);
  if (!Number.isInteger(slippageBps) || slippageBps < 1 || slippageBps > config.maxSlippageBps) {
    throw new Error("slippageBps is outside the configured safety limit");
  }
  return { inputMint, outputMint, amount: String(amount), slippageBps };
}

app.get("/api/health", (_req, res) => {
  res.json({
    service: "SOL Trading Platform",
    status: "online",
    mode: config.dryRun ? "DRY_RUN" : "LIVE_CONFIGURED",
    liveTrading: liveTradingReadiness()
  });
});

app.get("/api/wallet", requireAdmin, (_req, res) => {
  try {
    const wallet = getWallet();
    res.json({ configured: true, publicKey: wallet.publicKey.toBase58() });
  } catch (error) {
    res.status(503).json({ configured: false, error: error.message });
  }
});

app.post("/api/engine/analyze", requireAdmin, async (req, res) => {
  try {
    const { solAmountLamports, prices, slippageBps = 30 } = req.body ?? {};
    if (!/^\\d+$/.test(String(solAmountLamports ?? "")) || BigInt(solAmountLamports) <= 0n) {
      throw new Error("solAmountLamports must be a positive integer in lamports");
    }
    if (BigInt(solAmountLamports) > config.maxSwapInputAmount) {
      throw new Error("Analysis amount exceeds MAX_SWAP_INPUT_AMOUNT");
    }
    const analysis = await analyzeWithFiveBots({ solAmountLamports, prices, slippageBps });
    res.json(analysis);
  } catch (error) {
    res.status(400).json({ error: error.message, details: error.details });
  }
});

app.post("/api/swap/quote", requireAdmin, async (req, res) => {
  try {
    const params = validateSwap(req.body);
    const quote = await getQuote(params);
    res.json({ mode: "quote_only", quote });
  } catch (error) {
    res.status(400).json({ error: error.message, details: error.details });
  }
});

app.post("/api/swap/execute", requireAdmin, async (req, res) => {
  try {
    const params = validateSwap(req.body);
    const readiness = liveTradingReadiness();
    if (!readiness.ready) {
      return res.status(423).json({
        error: "Live execution is locked by safety configuration",
        readiness
      });
    }

    const order = await getOrder(params);
    if (!order?.transaction || !order?.requestId) {
      return res.status(502).json({ error: "Jupiter did not return an executable order" });
    }

    const result = await signAndExecute(order);
    if (result.status !== "Success") {
      return res.status(502).json({ error: "Jupiter execution was not successful", result });
    }
    res.json({
      status: result.status,
      signature: result.signature,
      inputAmount: result.inputAmountResult,
      outputAmount: result.outputAmountResult,
      explorerUrl: result.signature ? `https://solscan.io/tx/${result.signature}` : null
    });
  } catch (error) {
    res.status(400).json({ error: error.message, details: error.details });
  }
});

app.use((error, _req, res, _next) => {
  res.status(500).json({ error: "Internal server error" });
});

app.listen(config.port, () => {
  console.log(`SOL service listening on port ${config.port}`);
});
