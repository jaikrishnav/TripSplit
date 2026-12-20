// money.js
// All money is stored and calculated in INTEGER PAISE. Never use floats for money.
// 1 rupee = 100 paise. Rupee strings are parsed only at the edge (validation / UI).

// A single expense or item cannot be larger than Rs 100 crore (10^11 paise).
// This cap keeps every intermediate Number safely inside JavaScript's exact
// integer range (2^53 - 1). For base * gst_bps the largest product is 10^15.
export const MAX_AMOUNT_PAISE = 100_000_000_000;

/**
 * Check that a value is a whole, non-negative amount of paise.
 * Throws a plain Error with a clear message. Pure and reusable in tests.
 */
export function assertPaise(value, label = 'amount') {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`${label} must be an integer number of paise`);
  }
  if (value < 0) {
    throw new Error(`${label} cannot be negative`);
  }
  if (value > MAX_AMOUNT_PAISE) {
    throw new Error(`${label} is larger than the supported maximum`);
  }
  return value;
}

/**
 * Split totalPaise evenly among participantIds using the LARGEST-REMAINDER method.
 *
 * Why this exists:
 *   Rs 100 (10000 paise) / 3 people = 3333.333... paise each. We must not lose
 *   the spare paisa, and we must not use fractions. So:
 *
 *   1. base     = floor(total / n)    -> 3333 paise for everyone
 *   2. remainder = total - base * n  -> 1 spare paisa
 *   3. The first `remainder` people in canonical order get base + 1 paisa.
 *      The others get base.
 *
 * Result: 3334, 3333, 3333. The shares always add up to EXACTLY totalPaise.
 *
 * Canonical order: the caller passes participantIds already sorted by
 * (position, id). For equal shares only the positions in this array matter;
 * this function itself is deterministic for a given array.
 *
 * @param {number} totalPaise - integer paise, >= 0
 * @param {string[]} participantIds - unique ids, in canonical order
 * @returns {Record<string, number>} map of participant id -> share in paise
 */
export function splitEvenly(totalPaise, participantIds) {
  if (!Number.isSafeInteger(totalPaise) || totalPaise < 0) {
    throw new Error('totalPaise must be a non-negative integer');
  }
  if (!Array.isArray(participantIds)) {
    throw new Error('participantIds must be an array');
  }
  if (new Set(participantIds).size !== participantIds.length) {
    throw new Error('participantIds must not contain duplicates');
  }
  if (participantIds.length === 0) {
    if (totalPaise > 0) {
      throw new Error('Cannot split a positive amount among zero people');
    }
    return {};
  }

  const count = participantIds.length;
  const base = Math.floor(totalPaise / count);
  // remainder = total mod count, written with integer arithmetic.
  const remainder = totalPaise - base * count;

  const shares = {};
  participantIds.forEach((id, index) => {
    // The first `remainder` people absorb one extra paisa each.
    shares[id] = base + (index < remainder ? 1 : 0);
  });

  // Runtime invariant: the parts must add back up to the whole.
  const sum = Object.values(shares).reduce((total, value) => total + value, 0);
  if (sum !== totalPaise) {
    throw new Error('Share invariant failed: shares do not sum to the total');
  }

  return shares;
}

/**
 * GST on one item, in paise, using ROUND HALF UP with integer math only.
 *
 * gst_bps is in BASIS POINTS: 1% = 100 bps, so 5% = 500, 18% = 1800, 0% = 0.
 *
 *   tax = floor((base_paise * gst_bps + 5000) / 10000)
 *
 * Adding 5000 before dividing by 10000 is the integer way to round half up.
 * Example: base = 60000 paise, GST = 5% (500 bps)
 *          (60000 * 500 + 5000) / 10000 = 3000.5 -> floor 3000 paise (Rs 30).
 * Example: base = 333 paise, GST = 18% (1800 bps)
 *          (333 * 1800 + 5000) / 10000 = 60.44 -> floor 60 paise.
 */
export function computeGstPaise(basePaise, gstBps) {
  if (!Number.isSafeInteger(basePaise) || basePaise < 0) {
    throw new Error('basePaise must be a non-negative integer');
  }
  if (!Number.isInteger(gstBps) || gstBps < 0 || gstBps > 10000) {
    throw new Error('gstBps must be an integer between 0 and 10000');
  }
  if (basePaise > MAX_AMOUNT_PAISE) {
    throw new Error('basePaise is larger than the supported maximum');
  }
  // At the maximum base (10^11) and GST (10000 bps) the product is 10^15,
  // which is below Number.MAX_SAFE_INTEGER (about 9 * 10^15).
  return Math.floor((basePaise * gstBps + 5000) / 10000);
}

/** GST rate helper: percentage number -> basis points (for docs and tests). */
export function percentToBps(percent) {
  if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
    throw new Error('percent must be an integer between 0 and 100');
  }
  return percent * 100;
}
