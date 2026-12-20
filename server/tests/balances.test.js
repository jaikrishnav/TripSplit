import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeBalances } from '../src/lib/balances.js';

const participants = [
  { id: 'a', name: 'A' },
  { id: 'b', name: 'B' },
  { id: 'c', name: 'C' },
];

const expenses = [
  // A pays 300 for everyone -> each share 100. A is owed 200 in total.
  { amount_paise: 30000, paid_by: 'a', shares: { a: 10000, b: 10000, c: 10000 } },
  // B pays 120 for B and C -> each share 60. B is owed 60 from C.
  { amount_paise: 12000, paid_by: 'b', shares: { b: 6000, c: 6000 } },
];

const byId = (result) => Object.fromEntries(result.perParticipant.map((person) => [person.id, person]));

describe('computeBalances', () => {
  it('computes paid, share and net = paid - share', () => {
    const result = computeBalances(participants, expenses);
    assert.equal(result.totalSpentPaise, 42000);
    assert.equal(result.totalSettledPaise, 0);

    const people = byId(result);
    assert.equal(people.a.paid, 30000);
    assert.equal(people.a.share, 10000);
    assert.equal(people.a.net, 20000);
    assert.equal(people.b.paid, 12000);
    assert.equal(people.b.share, 16000);
    assert.equal(people.b.net, -4000);
    assert.equal(people.c.paid, 0);
    assert.equal(people.c.share, 16000);
    assert.equal(people.c.net, -16000);

    assert.equal(result.perParticipant.reduce((sum, person) => sum + person.net, 0), 0);
    // With no repayments, outstanding equals the raw net.
    for (const person of result.perParticipant) {
      assert.equal(person.settledSoFar, 0);
      assert.equal(person.outstanding, person.net);
    }
  });

  it('treats absent share keys as zero shares', () => {
    const result = computeBalances(participants, [
      { amount_paise: 500, paid_by: 'a', shares: { b: 500 } },
    ]);
    const people = byId(result);
    assert.equal(people.a.paid, 500);
    assert.equal(people.a.share, 0);
    assert.equal(people.a.net, 500);
    assert.equal(people.b.share, 500);
    assert.equal(people.b.net, -500);
    assert.equal(people.c.net, 0);
  });

  it('returns zeros when there are no expenses', () => {
    const result = computeBalances(participants, []);
    assert.equal(result.totalSpentPaise, 0);
    assert.ok(result.perParticipant.every((person) => person.paid === 0 && person.share === 0 && person.net === 0));
  });

  it('applies partial repayments to outstanding balances', () => {
    // B owes 40 (net -4000). B repays 1500 (Rs 15).
    const result = computeBalances(participants, expenses, [
      { from_participant: 'b', to_participant: 'a', amount_paise: 1500 },
    ]);
    const people = byId(result);

    assert.equal(people.a.net, 20000);
    assert.equal(people.a.settledSoFar, -1500);
    assert.equal(people.a.outstanding, 18500);
    assert.equal(people.b.net, -4000);
    assert.equal(people.b.settledSoFar, 1500);
    assert.equal(people.b.outstanding, -2500);
    assert.equal(people.c.outstanding, -16000);

    assert.equal(result.perParticipant.reduce((sum, person) => sum + person.outstanding, 0), 0);
    assert.equal(result.totalSettledPaise, 1500);
  });

  it('flips the sign when a repayment is larger than the outstanding amount', () => {
    // B owes 40 but repays 50 -> A now owes B 10.
    const result = computeBalances(participants, expenses, [
      { from_participant: 'b', to_participant: 'a', amount_paise: 5000 },
    ]);
    const people = byId(result);
    assert.equal(people.b.outstanding, 1000);
    assert.equal(people.a.outstanding, 15000);
    assert.equal(people.b.outstanding + people.a.outstanding + people.c.outstanding, 0);
  });

  it('rejects corrupt stored data through its invariants', () => {
    // Shares sum to 9999 but the expense says 10000.
    assert.throws(
      () =>
        computeBalances(participants, [
          { amount_paise: 10000, paid_by: 'a', shares: { a: 3334, b: 3333, c: 3322 } },
        ]),
      /share invariant failed/i,
    );

    // Payer is not part of the trip.
    assert.throws(
      () => computeBalances(participants, [{ amount_paise: 100, paid_by: 'z', shares: { a: 100 } }]),
      /not in this trip/,
    );

    // Share belongs to an unknown person.
    assert.throws(
      () => computeBalances(participants, [{ amount_paise: 100, paid_by: 'a', shares: { z: 100 } }]),
      /not in this trip/,
    );

    // Repayment between the same person is meaningless.
    assert.throws(
      () =>
        computeBalances(participants, [], [
          { from_participant: 'a', to_participant: 'a', amount_paise: 100 },
        ]),
      /two different people/,
    );
  });
});
