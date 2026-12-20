import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_AMOUNT_PAISE,
  computeGstPaise,
  percentToBps,
  splitEvenly,
} from '../src/lib/money.js';

const sumOf = (object) => Object.values(object).reduce((total, value) => total + value, 0);

describe('splitEvenly (largest-remainder method)', () => {
  it('splits Rs 100 among 3 people as 3334, 3333, 3333 paise', () => {
    const shares = splitEvenly(10000, ['a', 'b', 'c']);
    assert.deepEqual(shares, { a: 3334, b: 3333, c: 3333 });
    assert.equal(sumOf(shares), 10000);
  });

  it('gives the single spare paisa to the first person in canonical order', () => {
    const shares = splitEvenly(1, ['a', 'b', 'c']);
    assert.deepEqual(shares, { a: 1, b: 0, c: 0 });
    assert.equal(sumOf(shares), 1);
  });

  it('uses the array order as the canonical order', () => {
    // The caller sorts by (position, id). The first id in the array gets the spare paisa.
    const shares = splitEvenly(100, ['b', 'c', 'a']);
    assert.deepEqual(shares, { b: 34, c: 33, a: 33 });
  });

  it('handles exact divisions and zero', () => {
    assert.deepEqual(splitEvenly(90000, ['a', 'b', 'c']), { a: 30000, b: 30000, c: 30000 });
    assert.deepEqual(splitEvenly(0, ['a', 'b']), { a: 0, b: 0 });
    assert.deepEqual(splitEvenly(0, []), {});
  });

  it('always sums exactly to the total for many sizes', () => {
    for (let people = 1; people <= 12; people += 1) {
      const ids = Array.from({ length: people }, (_, index) => `p${index}`);
      for (const total of [1, 7, 99, 100, 101, 10000, 241000, 999999]) {
        const shares = splitEvenly(total, ids);
        const values = Object.values(shares);
        assert.equal(sumOf(shares), total);
        // Shares never differ by more than one paisa.
        assert.ok(Math.max(...values) - Math.min(...values) <= 1);
      }
    }
  });

  it('rejects invalid input', () => {
    assert.throws(() => splitEvenly(100, []), /zero people/);
    assert.throws(() => splitEvenly(100, ['a', 'a']), /duplicates/);
    assert.throws(() => splitEvenly(-1, ['a']), /non-negative/);
    assert.throws(() => splitEvenly(100.5, ['a']), /non-negative/);
    assert.throws(() => splitEvenly(Number.MAX_SAFE_INTEGER + 1, ['a']), /non-negative/);
  });
});

describe('computeGstPaise (round half up, integer math)', () => {
  it('computes the official bill items', () => {
    // Thukpa: Rs 600 at 5% -> Rs 30 tax, Rs 630 total
    assert.equal(computeGstPaise(60000, percentToBps(5)), 3000);
    // Special Platter: Rs 400 at 18% -> Rs 72 tax, Rs 472 total
    assert.equal(computeGstPaise(40000, percentToBps(18)), 7200);
    // Bottled Water: Rs 8 at 0% -> no tax
    assert.equal(computeGstPaise(800, percentToBps(0)), 0);
  });

  it('rounds exact halves up', () => {
    assert.equal(computeGstPaise(1, 5000), 1); // 0.5 paisa -> 1
    assert.equal(computeGstPaise(1, 4999), 0); // 0.4999 paisa -> 0
    assert.equal(computeGstPaise(333, 1800), 60); // 59.94 -> 60
    assert.equal(computeGstPaise(333, 1500), 50); // 49.95 -> 50
    assert.equal(computeGstPaise(10, 250), 0); // 0.25 -> 0
    assert.equal(computeGstPaise(20, 250), 1); // 0.5 -> 1
  });

  it('works at the supported maximum without losing precision', () => {
    // 10^11 paise * 10000 bps + 5000 = 10^15 + 5000, still a safe integer.
    assert.equal(computeGstPaise(MAX_AMOUNT_PAISE, 10000), MAX_AMOUNT_PAISE);
  });

  it('rejects invalid rates and bases', () => {
    assert.throws(() => computeGstPaise(100, -1), /between 0 and 10000/);
    assert.throws(() => computeGstPaise(100, 10001), /between 0 and 10000/);
    assert.throws(() => computeGstPaise(100.5, 500), /non-negative/);
    assert.throws(() => computeGstPaise(-1, 500), /non-negative/);
  });
});
