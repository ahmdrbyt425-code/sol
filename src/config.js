import "dotenv/config";

const bool = (value, fallback = false) => {
  if (value == null || value === "") return fallback;
  return String(value).toLowerCase() === "true";
};

const positiveInt = (value, fallback) => {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
};

export const config = Object.freeze({
  port: positiveInt(process.env.PORT, 3000),
  nodeEnv: process.env.NODE_ENV ?? "development",
  jupiterApiKey: process.env.JUPITER_API_KEY ?? "",
  privateKey: process.env.SOLANA_PRIVATE_KEY ?? "",
  rpcUrl: process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com",
  solMint: process.env.SOL_MINT ?? "So11111111111111111111111111111111111111112",
  usdcMint: process.env.USDC_MINT ?? "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  liveTradingEnabled: bool(process.env.LIVE_TRADING_ENABLED, false),
  dryRun: bool(process.env.DRY_RUN, true),
  confirmLiveTrading: process.env.CONFIRM_LIVE_TRADING ?? "NO",
  adminApiToken: process.env.ADMIN_API_TOKEN ?? "",
  maxSwapInputAmount: BigInt(positiveInt(process.env.MAX_SWAP_INPUT_AMOUNT, 10_000_000)),
  maxSlippageBps: positiveInt(process.env.MAX_SLIPPAGE_BPS, 50)
});

export function liveTradingReadiness() {
  const checks = {
    liveFlag: config.liveTradingEnabled,
    dryRunDisabled: !config.dryRun,
    explicitConfirmation: config.confirmLiveTrading === "YES",
    apiKeyConfigured: Boolean(config.jupiterApiKey),
    walletConfigured: Boolean(config.privateKey),
    adminTokenConfigured: Boolean(config.adminApiToken)
  };
  return {
    ready: Object.values(checks).every(Boolean),
    checks
  };
}
