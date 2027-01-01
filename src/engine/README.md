# ARB strategy adapter

This directory adapts strategy concepts from ARBProtocol/solana-jupiter-bot.
The upstream project uses Jupiter V4; this platform uses its existing Jupiter
Swap API v2 quote layer instead of importing the deprecated V4 SDK.

## Current scope

- arb-adapter.js: SOL/USDC round-trip quote analysis and PingPong signal helper.
- five-bot-engine.js: five isolated analysis workers (arbitrage, PingPong,
  momentum, mean reversion, and route-risk).
- All workers are analysis-only. They do not sign, submit, or retry transactions.
- The engine is not wired to an unattended trading loop or public endpoint.

## Before enabling execution

Add automated tests with mocked Jupiter responses, validate quote response
schemas against the live API, model network/priority fees and price impact,
persist signals and fills, add per-wallet exposure limits and kill switches,
and perform a funded low-value test only after explicit owner approval.


## Validation

Run `npm run check` and `npm test`. GitHub Actions runs both on pushes to
the integration branch and on pull requests targeting main. The current unit
tests cover the PingPong signal boundaries and invalid price rejection.
