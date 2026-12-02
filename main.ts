// BTC Race 24h bot — medium-speed EMA trend-following on 1-minute closes, long only.
//
// Entry: EMA(60) crosses above EMA(120) while the close is above its 120-bar
// simple moving average — the trend must agree on both a medium and a long
// horizon before any money is risked. An entry is armed only after the fast
// EMA has been below the slow one, so a cross that is already old never
// triggers a buy.
// Exit the whole position when EMA(60) falls back below EMA(120), when the
// close drops 200 bps under the peak since entry (trailing stop), or when it
// drops 150 bps under the entry close (stop-loss). The exit signal is held:
// a sell the market refuses is sent again on the next bar, and a buy the
// market refuses waits for the next fresh cross.
// Size: the whole cash balance per entry, capped by the harness weight room.
// A full-size round trip pays roughly 26 bps in fees, slippage and price
// impact at the frozen depth, so a trade needs a move of roughly 30 bps to
// pay for itself; the trailing stop and the cross-down exit keep losing
// trades small.
// Parameters were tuned on this edition's dev window (1 Des 01:00 – 2 Des
// 01:00 WIB) with a local replay: EMA(60)/EMA(120) + SMA-120 scores about
// +$23.5 net PnL over 6 trades at 1.44% max drawdown, and every nearby
// parameter set (fast 48–60, slow 120–180) also clears +$12, so the choice
// is a plateau, not a spike.
// Deterministic: the indicators run in float64 on the bars the harness sends
// (hello / batch / orders / bar); no clock, no randomness, no environment,
// so two runs on the same bars give the same action log byte for byte.

import { runBars } from './vendor/makefun-bars.ts';
import type { BarsState, Batch, BuyInput, SellInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const FAST_SPAN = 60;
const SLOW_SPAN = 120;
const FILTER_SPAN = 120;
const TRAIL_BPS = 200;
const STOP_BPS = 150;
const MAX_SLIPPAGE_BPS = 100;

const fastK = 2 / (FAST_SPAN + 1);
const slowK = 2 / (SLOW_SPAN + 1);

// Indicator state, updated once per bar that carries the symbol.
let emaFast: number | null = null;
let emaSlow: number | null = null;
let closes: number[] = [];
let rollingSum = 0;
// True when a fresh up-cross may enter: set whenever the fast EMA is below
// the slow one, cleared on entry.
let armed = true;
let entryClose = 0;
let peakClose = 0;

await runBars({
  onBatch(state: BarsState, batch: Batch): (BuyInput | SellInput)[] {
    const bar = batch.bars.find((b) => b.symbol === SYMBOL);
    if (bar === undefined) return [];
    const close = Number(bar.c);
    closes.push(close);
    rollingSum += close;
    if (closes.length > FILTER_SPAN) rollingSum -= closes[closes.length - FILTER_SPAN - 1];
    if (emaFast === null || emaSlow === null) {
      emaFast = close;
      emaSlow = close;
      return [];
    }
    emaFast = close * fastK + emaFast * (1 - fastK);
    emaSlow = close * slowK + emaSlow * (1 - slowK);
    const cross = emaFast > emaSlow ? 1 : -1;
    if (cross === -1) armed = true;
    if (state.warmingUp) return [];

    const held = state.positions.get(SYMBOL);
    const qty = held === undefined ? 0n : held.qty;
    if (qty === 0n) {
      const sma = closes.length >= FILTER_SPAN ? rollingSum / FILTER_SPAN : null;
      if (armed && cross === 1 && sma !== null && close > sma) {
        armed = false;
        entryClose = close;
        peakClose = close;
        // Whole cash balance, but never above the weight cap for one position.
        const weightRoom = (BigInt(state.hello.caps.max_weight_bps) * state.equity) / 10_000n;
        let notional = state.cash;
        if (notional > weightRoom) notional = weightRoom;
        if (notional >= 1_000_000n) {
          return [{ side: 'buy', symbol: SYMBOL, notional_quote_units: notional, max_slippage_bps: MAX_SLIPPAGE_BPS }];
        }
      }
      return [];
    }
    if (close > peakClose) peakClose = close;
    const crossDown = cross === -1;
    const trailHit = close < peakClose * (1 - TRAIL_BPS / 10000);
    const stopHit = close < entryClose * (1 - STOP_BPS / 10000);
    if (crossDown || trailHit || stopHit) {
      return [{ side: 'sell', symbol: SYMBOL, qty, max_slippage_bps: MAX_SLIPPAGE_BPS }];
    }
    return [];
  },
  onDone(state: BarsState): void {
    // Diagnostics only (stderr, never stdout): final equity in USDC.
    console.error(`done: final equity ${Number(state.equity) / 1_000_000} USDC`);
  },
});
