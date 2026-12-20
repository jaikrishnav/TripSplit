import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { minimumTransfers } from '../src/lib/settle.js';

/** Apply transfers to balances and return the ending balances. */
function applyTransfers(balances, transfers) {
  const remaining = new Map(balances.map((balance) => [balance.id, balance.net]));
  for (const transfer of transfers) {
    remaining.set(transfer.from, remaining.get(transfer.from) + transfer.amount);
    remaining.set(transfer.to, remaining.get(transfer.to) - transfer.amount);
  }
  return remaining;
}

function assertAllZero(remaining) {
  for (const amount of remaining.values()) assert.equal(amount, 0);
}

describe('minimumTransfers', () => {
  it('settles a chain A owes B 200, B owes C 200 with one transfer A -> C', () => {
    const balances = [
      { id: 'a', net: -20000 },
      { id: 'b', net: 0 },
      { id: 'c', net: 20000 },
    ];
    const transfers = minimumTransfers(balances);
    assert.deepEqual(transfers, [{ from: 'a', to: 'c', amount: 20000 }]);
    assertAllZero(applyTransfers(balances, transfers));
  });

  it('returns no transfers when everyone is already even', () => {
    assert.deepEqual(minimumTransfers([]), []);
    assert.deepEqual(minimumTransfers([{ id: 'a', net: 0 }, { id: 'b', net: 0 }]), []);
  });

  it('settles the official Arunachal balances in exactly three transfers', () => {
    const balances = [
      { id: 'aarav', net: 8800 },
      { id: 'bhavya', net: 28800 },
      { id: 'charan', net: 49800 },
      { id: 'diya', net: -87400 },
    ];
    const transfers = minimumTransfers(balances);

    assert.equal(transfers.length, 3);
    assert.deepEqual(transfers, [
      { from: 'diya', to: 'aarav', amount: 8800 },
      { from: 'diya', to: 'bhavya', amount: 28800 },
      { from: 'diya', to: 'charan', amount: 49800 },
    ]);
    assertAllZero(applyTransfers(balances, transfers));
  });

  it('matches exact debtor/creditor pairs first', () => {
    const balances = [
      { id: 'a', net: -10000 },
      { id: 'b', net: 10000 },
      { id: 'c', net: -5000 },
      { id: 'd', net: 3000 },
      { id: 'e', net: 2000 },
    ];
    const transfers = minimumTransfers(balances);
    assert.deepEqual(transfers, [
      { from: 'a', to: 'b', amount: 10000 },
      { from: 'c', to: 'd', amount: 3000 },
      { from: 'c', to: 'e', amount: 2000 },
    ]);
    assertAllZero(applyTransfers(balances, transfers));
  });

  it('beats pure greedy because DP finds more zero-sum groups', () => {
    // Pure greedy (largest debtor pays largest creditor) needs 7 transfers here.
    // The DP finds two independent zero-sum groups and needs only 6.
    const balances = [
      { id: 'p1', net: 5 },
      { id: 'p2', net: -9 },
      { id: 'p3', net: -12 },
      { id: 'p4', net: 3 },
      { id: 'p5', net: 7 },
      { id: 'p6', net: 2 },
      { id: 'p7', net: 10 },
      { id: 'p8', net: -6 },
    ];
    const transfers = minimumTransfers(balances);

    assert.equal(transfers.length, 6);
    assertAllZero(applyTransfers(balances, transfers));

    // Group one: p3 owes p6 and p7. Group two: p2 and p8 pay p1, p4 and p5.
    const groupTwo = new Set(['p1', 'p2', 'p4', 'p5', 'p8']);
    const groupTwoTransfers = transfers.filter(
      (transfer) => groupTwo.has(transfer.from) || groupTwo.has(transfer.to),
    );
    assert.equal(groupTwoTransfers.length, 4);
  });

  it('falls back to greedy when more than 12 people remain and still zeroes everyone', () => {
    // 14 people, no exact debtor/creditor pairs.
    const balances = [
      { id: 'd1', net: -101 },
      { id: 'd2', net: -201 },
      { id: 'd3', net: -301 },
      { id: 'd4', net: -401 },
      { id: 'd5', net: -501 },
      { id: 'd6', net: -601 },
      { id: 'd7', net: -701 },
      { id: 'c1', net: 150 },
      { id: 'c2', net: 250 },
      { id: 'c3', net: 350 },
      { id: 'c4', net: 450 },
      { id: 'c5', net: 550 },
      { id: 'c6', net: 650 },
      { id: 'c7', net: 407 },
    ];
    const transfers = minimumTransfers(balances);
    assert.ok(transfers.length <= 13);
    assertAllZero(applyTransfers(balances, transfers));
    for (const transfer of transfers) {
      assert.ok(Number.isInteger(transfer.amount));
      assert.ok(transfer.amount > 0);
    }
  });

  it('is deterministic, even when the input order changes', () => {
    const balances = [
      { id: 'diya', net: -87400 },
      { id: 'charan', net: 49800 },
      { id: 'bhavya', net: 28800 },
      { id: 'aarav', net: 8800 },
    ];
    const first = minimumTransfers(balances);
    const second = minimumTransfers([...balances].reverse());
    assert.deepEqual(first, second);
    assert.deepEqual(first, minimumTransfers(balances));
  });

  it('handles fractional-looking paise totals without losing a paisa', () => {
    const balances = [
      { id: 'a', net: -3334 },
      { id: 'b', net: -3333 },
      { id: 'c', net: 3333 },
      { id: 'd', net: 3334 },
    ];
    const transfers = minimumTransfers(balances);
    assertAllZero(applyTransfers(balances, transfers));
    for (const transfer of transfers) assert.ok(Number.isSafeInteger(transfer.amount));
  });

  it('rejects unbalanced input and invalid balances', () => {
    assert.throws(
      () => minimumTransfers([{ id: 'a', net: -100 }, { id: 'b', net: 50 }]),
      /sum to zero/,
    );
    assert.throws(() => minimumTransfers([{ id: 'a', net: 1.5 }]), /integer/);
    assert.throws(() => minimumTransfers([{ id: 'a', net: 1 }, { id: 'a', net: -1 }]), /Duplicate/);
  });
});
