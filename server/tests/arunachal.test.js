import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeBalances } from '../src/lib/balances.js';
import { minimumTransfers } from '../src/lib/settle.js';
import {
  computeEqualShares,
  computeItemizedShares,
  computeSubsetShares,
} from '../src/lib/splits.js';

// ============================================================================
// MANDATORY ACCEPTANCE TEST: THE OFFICIAL ARUNACHAL EXAMPLE
// All values below are integer paise. Rs 1 = 100 paise.
// ============================================================================

describe('Official Arunachal worked example (pure functions)', () => {
  const participants = [
    { id: 'aarav', name: 'Aarav', position: 0 },
    { id: 'bhavya', name: 'Bhavya', position: 1 },
    { id: 'charan', name: 'Charan', position: 2 },
    { id: 'diya', name: 'Diya', position: 3 },
  ];
  const ids = participants.map((person) => person.id);

  it('1. Roadside Momos: Aarav pays Rs 400, equal among all 4', () => {
    const shares = computeEqualShares(40000, ids);
    assert.deepEqual(shares, { aarav: 10000, bhavya: 10000, charan: 10000, diya: 10000 });
  });

  it('2. Shared Sumo Cab: Bhavya pays Rs 900, subset Bhavya, Charan, Diya', () => {
    const shares = computeSubsetShares(90000, ['bhavya', 'charan', 'diya']);
    assert.deepEqual(shares, { bhavya: 30000, charan: 30000, diya: 30000 });
    assert.equal(shares.aarav, undefined);
  });

  it('3. Bomdila Restaurant: Charan pays the itemized bill of Rs 1,110', () => {
    const bill = computeItemizedShares([
      { name: 'Thukpa', base_paise: 60000, gst_bps: 500, assignee_ids: ['aarav', 'bhavya', 'charan'] },
      { name: 'Special Platter', base_paise: 40000, gst_bps: 1800, assignee_ids: ['diya'] },
      { name: 'Bottled Water', base_paise: 800, gst_bps: 0, assignee_ids: ids },
    ]);

    assert.deepEqual(bill.items.map((item) => item.total_paise), [63000, 47200, 800]);
    assert.equal(bill.total_paise, 111000);
    assert.deepEqual(bill.shares, { aarav: 21200, bhavya: 21200, charan: 21200, diya: 47400 });
  });

  it('produces the official balances', () => {
    const momos = computeEqualShares(40000, ids);
    const cab = computeSubsetShares(90000, ['bhavya', 'charan', 'diya']);
    const restaurant = computeItemizedShares([
      { name: 'Thukpa', base_paise: 60000, gst_bps: 500, assignee_ids: ['aarav', 'bhavya', 'charan'] },
      { name: 'Special Platter', base_paise: 40000, gst_bps: 1800, assignee_ids: ['diya'] },
      { name: 'Bottled Water', base_paise: 800, gst_bps: 0, assignee_ids: ids },
    ]);

    const expenses = [
      { amount_paise: 40000, paid_by: 'aarav', shares: momos },
      { amount_paise: 90000, paid_by: 'bhavya', shares: cab },
      { amount_paise: restaurant.total_paise, paid_by: 'charan', shares: restaurant.shares },
    ];

    const result = computeBalances(participants, expenses);

    assert.equal(result.totalSpentPaise, 241000); // Rs 2,410
    assert.deepEqual(
      result.perParticipant.map(({ id, paid, share, net }) => ({ id, paid, share, net })),
      [
        { id: 'aarav', paid: 40000, share: 31200, net: 8800 },
        { id: 'bhavya', paid: 90000, share: 61200, net: 28800 },
        { id: 'charan', paid: 111000, share: 61200, net: 49800 },
        { id: 'diya', paid: 0, share: 87400, net: -87400 },
      ],
    );

    assert.equal(result.perParticipant.reduce((sum, person) => sum + person.net, 0), 0);
  });

  it('produces the official minimum-transfer plan: exactly 3 transfers', () => {
    const plan = minimumTransfers([
      { id: 'aarav', net: 8800 },
      { id: 'bhavya', net: 28800 },
      { id: 'charan', net: 49800 },
      { id: 'diya', net: -87400 },
    ]);

    assert.equal(plan.length, 3);
    assert.deepEqual(plan, [
      { from: 'diya', to: 'aarav', amount: 8800 },
      { from: 'diya', to: 'bhavya', amount: 28800 },
      { from: 'diya', to: 'charan', amount: 49800 },
    ]);
  });
});
