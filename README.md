# BTC Race 24h Bot — 1800 Edition

[![make.fun](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/BendiCooL/btc-race-24h-bot-1800/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/BendiCooL/btc-race-24h-bot-1800/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800)

A deterministic trend-following bot for the [BTC Race 24h bounty](https://make.fun/bounty/btc-race-24h-20261201-1800) (cbBTC/USDC, 1-minute bars, long only).

## Strategy

- **Entry:** EMA(60) crosses above EMA(120) while the close is above its 120-bar SMA. An entry is armed only after the fast EMA has been below the slow one.
- **Exit:** the whole position when EMA(60) falls back below EMA(120), on a 200 bps trailing stop under the peak since entry, or on a 150 bps stop-loss under the entry close.
- **Size:** the whole cash balance per entry, capped by the harness weight room.
- **Determinism:** indicators run in float64 on the bars the harness sends (`hello` / `batch` / `orders` / `bar`); no clock, no randomness, no environment — two runs on the same bars give the same action log byte for byte.

Parameters were tuned on this edition's dev window (1 Des 01:00 – 2 Des 01:00 WIB) with a local replay: about +$23.5 net PnL over 6 trades at 1.44% max drawdown, with every nearby parameter set also clearing +$12.

## Layout

- `main.ts` — the bot (Node 22, stdlib only, speaks `agent-fun/bars-replay/v1` over NDJSON stdin/stdout via the SDK shim).
- `vendor/makefun-bars.ts` — the kit SDK shim, copied byte-for-byte.

## License

MIT — see [LICENSE](LICENSE).
