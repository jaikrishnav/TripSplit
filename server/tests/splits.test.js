import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEqualShares,
  computeItemizedShares,
  computeSubsetShares,
} from '../src/lib/splits.js';

const sum = (shares) => Object.values(shares).reduce((total, value) => total + value, 0);

describe('equal split', () => {
  it('splits the roadside momos bill among all four friends', () => {
    const shares = computeEqualShares(40000, ['aarav', 'bhavya', 'charan', 'diya']);
    assert.deepEqual(shares, { aarav: 10000, bhavya: 10000, charan: 10000, diya: 10000 });
    assert.equal(sum(shares), 40000);
  });

  it('rejects an empty participant list', () => {
    assert.throws(() => computeEqualShares(10000, []), /at least one/);
    assert.throws(() => computeEqualShares(10000, ['a', 'a']), /duplicates/);
  });
});

describe('subset split', () => {
  it('charges only Bhavya, Charan and Diya for the shared sumo cab', () => {
    const shares = computeSubsetShares(90000, ['bhavya', 'charan', 'diya']);
    assert.deepEqual(shares, { bhavya: 30000, charan: 30000, diya: 30000 });
    assert.equal(shares.aarav, undefined);
    assert.equal(sum(shares), 90000);
  });

  it('allows a payer who is not part of the subset', () => {
    // Aarav pays, but only Bhavya and Charan consume.
    const shares = computeSubsetShares(10001, ['bhavya', 'charan']);
    assert.deepEqual(shares, { bhavya: 5001, charan: 5000 });
    assert.equal(sum(shares), 10001);
  });
});

describe('itemized split with different GST rates', () => {
  const items = [
    { name: 'Thukpa', base_paise: 60000, gst_bps: 500, assignee_ids: ['aarav', 'bhavya', 'charan'] },
    { name: 'Special Platter', base_paise: 40000, gst_bps: 1800, assignee_ids: ['diya'] },
    { name: 'Bottled Water', base_paise: 800, gst_bps: 0, assignee_ids: ['aarav', 'bhavya', 'charan', 'diya'] },
  ];

  it('adds GST per item, then splits each item total', () => {
    const result = computeItemizedShares(items);

    assert.equal(result.items[0].tax_paise, 3000);
    assert.equal(result.items[0].total_paise, 63000);
    assert.deepEqual(result.items[0].assignee_shares, { aarav: 21000, bhavya: 21000, charan: 21000 });

    assert.equal(result.items[1].tax_paise, 7200);
    assert.equal(result.items[1].total_paise, 47200);
    assert.deepEqual(result.items[1].assignee_shares, { diya: 47200 });

    assert.equal(result.items[2].tax_paise, 0);
    assert.equal(result.items[2].total_paise, 800);
    assert.deepEqual(result.items[2].assignee_shares, { aarav: 200, bhavya: 200, charan: 200, diya: 200 });

    assert.equal(result.total_paise, 111000);
    assert.deepEqual(result.shares, { aarav: 21200, bhavya: 21200, charan: 21200, diya: 47400 });
    assert.equal(sum(result.shares), result.total_paise);
  });

  it('distributes odd paise per item to the first assignee in canonical order', () => {
    const result = computeItemizedShares([
      { name: 'Tea', base_paise: 100, gst_bps: 0, assignee_ids: ['b', 'c', 'a'] },
      { name: 'Biscuit', base_paise: 101, gst_bps: 0, assignee_ids: ['a', 'c'] },
    ]);
    assert.deepEqual(result.items[0].assignee_shares, { b: 34, c: 33, a: 33 });
    assert.deepEqual(result.items[1].assignee_shares, { a: 51, c: 50 });
    assert.deepEqual(result.shares, { b: 34, c: 83, a: 84 });
    assert.equal(sum(result.shares), result.total_paise);
  });

  it('rejects missing items, bad prices, bad GST and missing assignees', () => {
    assert.throws(() => computeItemizedShares([]), /at least one item/);
    assert.throws(
      () => computeItemizedShares([{ name: 'Tea', base_paise: 0, gst_bps: 0, assignee_ids: ['a'] }]),
      /greater than zero/,
    );
    assert.throws(
      () => computeItemizedShares([{ name: 'Tea', base_paise: 100, gst_bps: 10001, assignee_ids: ['a'] }]),
      /between 0 and 10000/,
    );
    assert.throws(
      () => computeItemizedShares([{ name: 'Tea', base_paise: 100, gst_bps: 500, assignee_ids: [] }]),
      /at least one/,
    );
    assert.throws(
      () => computeItemizedShares([{ name: 'Tea', base_paise: 100, gst_bps: 500, assignee_ids: ['a', 'a'] }]),
      /duplicates/,
    );
  });
});
