import assert from "node:assert/strict";
import test from "node:test";
import { leaveHistoryEntries } from "../../src/utils/historyExit.js";

test("a second click on close never steps back out of the store", () => {
  const steps = [];
  const listeners = new Set();
  globalThis.window = {
    history: { go: (delta) => steps.push(delta) },
    addEventListener: (_type, listener) => listeners.add(listener),
    removeEventListener: (_type, listener) => listeners.delete(listener),
    setTimeout: () => 1,
    clearTimeout: () => {},
  };
  try {
    assert.equal(leaveHistoryEntries(2), true);
    assert.equal(leaveHistoryEntries(2), false);
    assert.deepEqual(steps, [-2]);
    [...listeners].forEach((listener) => listener());
    assert.equal(listeners.size, 0);
    assert.equal(leaveHistoryEntries(), true);
    assert.deepEqual(steps, [-2, -1]);
    [...listeners].forEach((listener) => listener());
  } finally {
    delete globalThis.window;
  }
});
