// splits.js
// Pure functions that turn an expense into per-person shares (in paise).
// The server stores these shares as a snapshot. Balances are always rebuilt
// from the snapshot, so edits and deletes stay correct automatically.

import {
  MAX_AMOUNT_PAISE,
  assertPaise,
  computeGstPaise,
  splitEvenly,
} from './money.js';

/** Check a list of participant ids before splitting among them. */
function assertIds(participantIds, label) {
  if (!Array.isArray(participantIds) || participantIds.length === 0) {
    throw new Error(`${label} must contain at least one participant`);
  }
  if (new Set(participantIds).size !== participantIds.length) {
    throw new Error(`${label} must not contain duplicates`);
  }
}

/** Sum of a map of id -> paise. Used for the runtime invariants. */
function sumShares(shares) {
  return Object.values(shares).reduce((total, value) => total + value, 0);
}

/**
 * Equal split: everyone in the trip shares the expense equally.
 * participantIds must be in canonical order (position, id).
 */
export function computeEqualShares(totalPaise, participantIds) {
  assertPaise(totalPaise, 'expense amount');
  assertIds(participantIds, 'participant_ids');
  return splitEvenly(totalPaise, participantIds);
}

/**
 * Subset split: only the selected people share the expense equally.
 * The payer does not need to be in this list.
 */
export function computeSubsetShares(totalPaise, participantIds) {
  assertPaise(totalPaise, 'expense amount');
  assertIds(participantIds, 'participant_ids');
  return splitEvenly(totalPaise, participantIds);
}

/**
 * Itemized split. Each item is:
 *   { name, base_paise, gst_bps, assignee_ids }
 *
 * For every item:
 *   tax        = round-half-up GST on the base (integer paise)
 *   itemTotal  = base + tax
 *   each assignee pays itemTotal split evenly (largest-remainder method)
 *
 * The expense total is the sum of item totals. A person's share is the sum
 * of their shares across all items. assignee_ids must already be in canonical
 * order (position, id) so the spare paise go to the right people.
 *
 * @returns {{
 *   items: Array<{
 *     name: string, base_paise: number, gst_bps: number,
 *     tax_paise: number, total_paise: number,
 *     assignee_shares: Record<string, number>
 *   }>,
 *   shares: Record<string, number>,
 *   total_paise: number
 * }}
 */
export function computeItemizedShares(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('An itemized bill needs at least one item');
  }

  const shares = {};
  const computedItems = [];
  let grandTotal = 0;

  for (const item of items) {
    const basePaise = item.base_paise;
    const gstBps = item.gst_bps;

    assertPaise(basePaise, 'item base price');
    if (basePaise === 0) {
      throw new Error('item base price must be greater than zero');
    }
    const assigneeIds = item.assignee_ids;
    assertIds(assigneeIds, `assignees for "${item.name || 'item'}"`);

    // base + GST = item total. Both are whole paise.
    const taxPaise = computeGstPaise(basePaise, gstBps);
    const itemTotalPaise = basePaise + taxPaise;

    // Split the item total (including its tax) among its assignees.
    const assigneeShares = splitEvenly(itemTotalPaise, assigneeIds);

    for (const [participantId, sharePaise] of Object.entries(assigneeShares)) {
      shares[participantId] = (shares[participantId] || 0) + sharePaise;
    }

    grandTotal += itemTotalPaise;
    computedItems.push({
      name: item.name,
      base_paise: basePaise,
      gst_bps: gstBps,
      tax_paise: taxPaise,
      total_paise: itemTotalPaise,
      assignee_shares: assigneeShares,
    });
  }

  if (grandTotal > MAX_AMOUNT_PAISE) {
    throw new Error('Bill total is larger than the supported maximum');
  }

  // Runtime invariant: person shares add up to the bill grand total.
  if (sumShares(shares) !== grandTotal) {
    throw new Error('Share invariant failed: person shares do not sum to bill total');
  }

  return { items: computedItems, shares, total_paise: grandTotal };
}
