import test from "node:test";
import assert from "node:assert/strict";
import { evaluatePingPong } from "../src/engine/arb-adapter.js";

test("PingPong returns WAIT inside the threshold", () => {
  const result = evaluatePingPong({ entryPrice: 100, referencePrice: 100.1, thresholdBps: 25 });
  assert.equal(result.signal, "WAIT");
  assert.equal(result.executionAllowed, false);
});

test("PingPong detects an upward move as a sell candidate", () => {
  const result = evaluatePingPong({ entryPrice: 100, referencePrice: 100.3, thresholdBps: 25 });
  assert.equal(result.signal, "SELL_CANDIDATE");
  assert.equal(result.executionAllowed, false);
});

test("PingPong detects a downward move as a buy candidate", () => {
  const result = evaluatePingPong({ entryPrice: 100, referencePrice: 99.7, thresholdBps: 25 });
  assert.equal(result.signal, "BUY_CANDIDATE");
  assert.equal(result.executionAllowed, false);
});

test("PingPong rejects invalid prices", () => {
  assert.throws(() => evaluatePingPong({ entryPrice: 0, referencePrice: 100 }), /positive finite/);
});
