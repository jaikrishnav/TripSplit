// settle.js
// Finds a MINIMUM number of transfers that settles a set of balances.
//
// Input:  balances = [{ id, net }], where net > 0 means "should receive"
//         and net < 0 means "owes". Zeros are ignored.
// Output: transfers = [{ from, to, amount }] in paise.
//
// Why minimum transfers matter:
//   Every person who joins a settlement group of k people needs at most k-1
//   transfers. So if we split people into as many independent zero-sum groups
//   as possible, we need fewer transfers. For up to 12 people we find that
//   partition exactly with bitmask dynamic programming. Above 12 people we
//   fall back to the classic greedy method (largest debtor pays largest
//   creditor) to keep the runtime small.
//
// The algorithm is deterministic: ties are always broken by id.

/** Compare ids by code point so ordering never depends on the machine locale. */
function compareIds(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/** Check that an entry list is valid and return copies of the non-zero entries. */
function normalizeBalances(balances) {
  if (!Array.isArray(balances)) throw new Error('balances must be an array');

  const seen = new Set();
  const entries = [];

  for (const balance of balances) {
    if (!balance || typeof balance.id !== 'string' || balance.id.length === 0) {
      throw new Error('Every balance needs a non-empty string id');
    }
    if (seen.has(balance.id)) throw new Error(`Duplicate balance id: ${balance.id}`);
    seen.add(balance.id);

    if (!Number.isSafeInteger(balance.net)) {
      throw new Error('Every net balance must be an integer number of paise');
    }
    // Zeros are already settled; ignore them.
    if (balance.net !== 0) entries.push({ id: balance.id, amount: balance.net });
  }

  entries.sort((a, b) => compareIds(a.id, b.id));
  return entries;
}

/**
 * Greedy settlement of one group whose amounts sum to zero.
 * Largest debtor pays largest creditor, repeat. Each step settles at least
 * one person, so a group of k people needs at most k-1 transfers.
 */
function settleGreedily(entries, transfers) {
  const debtors = entries
    .filter((entry) => entry.amount < 0)
    .map((entry) => ({ id: entry.id, amount: -entry.amount })) // positive "owes" amount
    .sort((a, b) => b.amount - a.amount || compareIds(a.id, b.id));

  const creditors = entries
    .filter((entry) => entry.amount > 0)
    .map((entry) => ({ id: entry.id, amount: entry.amount }))
    .sort((a, b) => b.amount - a.amount || compareIds(a.id, b.id));

  let debtorIndex = 0;
  let creditorIndex = 0;

  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const debtor = debtors[debtorIndex];
    const creditor = creditors[creditorIndex];
    const amount = Math.min(debtor.amount, creditor.amount);

    transfers.push({ from: debtor.id, to: creditor.id, amount });
    debtor.amount -= amount;
    creditor.amount -= amount;

    if (debtor.amount === 0) debtorIndex += 1;
    if (creditor.amount === 0) creditorIndex += 1;
  }

  // The group must add up to zero, so nobody can be left with an amount.
  if (debtorIndex < debtors.length || creditorIndex < creditors.length) {
    throw new Error('Cannot settle a group whose balances do not sum to zero');
  }
}

/**
 * Partition entries (<= 12, total sum zero, none zero) into the MAXIMUM number
 * of zero-sum groups using bitmask DP.
 *
 * DP definition:
 *   sum[mask]   = sum of amounts selected by mask
 *   groups[mask] = maximum number of disjoint zero-sum groups we can form
 *                  using people from mask (leftover people are allowed).
 *
 * Recurrence: pick one person `i` from mask and drop them. Any best partition
 * of the rest is still possible. If the WHOLE of mask sums to zero, the
 * people left over (including `i`) can form one more zero-sum group.
 *
 *   groups[mask] = max(groups[mask without bit i]) + (sum[mask] == 0 ? 1 : 0)
 *
 * Complexity: O(n * 2^n). For n = 12 this is about 49,000 steps.
 */
function partitionIntoZeroSumGroups(entries) {
  const n = entries.length;
  const size = 1 << n;
  const sums = new Array(size).fill(0);
  const groups = new Array(size).fill(0);

  for (let mask = 1; mask < size; mask += 1) {
    // Lowest set bit = one person in this mask.
    const lowestBit = mask & -mask;
    const index = Math.log2(lowestBit); // exact integer for powers of two up to 2^12
    const withoutLowest = mask ^ lowestBit;

    sums[mask] = sums[withoutLowest] + entries[index].amount;

    let best = 0;
    let bits = mask;
    while (bits) {
      const bit = bits & -bits;
      best = Math.max(best, groups[mask ^ bit]);
      bits ^= bit;
    }
    groups[mask] = best + (sums[mask] === 0 ? 1 : 0);
  }

  // Rebuild the groups. Start with everyone, remove people one at a time.
  // When the sum of the remaining mask hits zero, the people removed since
  // the last zero form a complete zero-sum group.
  const fullMask = size - 1;
  const result = [];
  let mask = fullMask;
  let currentGroup = [];

  while (mask !== 0) {
    const maskSumsToZero = sums[mask] === 0;
    // If this mask sums to zero, groups[mask] counted it as one group.
    // Otherwise we are in the middle of building a group.
    const wanted = groups[mask] - (maskSumsToZero ? 1 : 0);

    let chosenIndex = -1;
    for (let i = 0; i < n; i += 1) {
      const bit = 1 << i;
      if ((mask & bit) !== 0 && groups[mask ^ bit] === wanted) {
        chosenIndex = i;
        break;
      }
    }
    if (chosenIndex === -1) throw new Error('DP reconstruction failed');

    currentGroup.push(entries[chosenIndex]);
    mask ^= 1 << chosenIndex;

    if (sums[mask] === 0) {
      result.push(currentGroup);
      currentGroup = [];
    }
  }

  return result;
}

/** Final safety check: applying all transfers must zero every balance. */
function verifyTransfers(entries, transfers) {
  const remaining = new Map(entries.map((entry) => [entry.id, entry.amount]));

  for (const transfer of transfers) {
    if (!(transfer.amount > 0)) throw new Error('Transfer amount must be positive');
    // The sender owes less (balance goes up towards zero).
    remaining.set(transfer.from, remaining.get(transfer.from) + transfer.amount);
    // The receiver is owed less (balance goes down towards zero).
    remaining.set(transfer.to, remaining.get(transfer.to) - transfer.amount);
  }

  for (const amount of remaining.values()) {
    if (amount !== 0) {
      throw new Error('Settlement verification failed: a balance is not zero');
    }
  }
}

/**
 * Compute a minimum-transfer settlement plan.
 *
 * Step 1: settle every debtor/creditor pair whose amounts match exactly.
 * Step 2: for the remaining people (<= 12), use DP to make the maximum
 *         number of zero-sum groups, then settle each group greedily.
 * Step 3: if more than 12 people remain, settle everyone greedily.
 *
 * @param {Array<{id: string, net: number}>} balances
 * @returns {Array<{from: string, to: string, amount: number}>}
 */
export function minimumTransfers(balances) {
  const entries = normalizeBalances(balances);
  const transfers = [];

  // Split into "owes" (positive amounts in `debtors`) and "is owed" lists.
  let debtors = entries
    .filter((entry) => entry.amount < 0)
    .map((entry) => ({ id: entry.id, amount: -entry.amount }))
    .sort((a, b) => b.amount - a.amount || compareIds(a.id, b.id));

  let creditors = entries
    .filter((entry) => entry.amount > 0)
    .map((entry) => ({ id: entry.id, amount: entry.amount }))
    .sort((a, b) => b.amount - a.amount || compareIds(a.id, b.id));

  // ---- Step 1: direct exact matches -------------------------------------
  // Largest creditor first; find a debtor who owes exactly the same amount.
  for (let c = 0; c < creditors.length; c += 1) {
    const creditor = creditors[c];
    if (creditor.amount === 0) continue;
    const debtorIndex = debtors.findIndex(
      (debtor) => debtor.amount === creditor.amount,
    );
    if (debtorIndex !== -1) {
      transfers.push({
        from: debtors[debtorIndex].id,
        to: creditor.id,
        amount: creditor.amount,
      });
      debtors[debtorIndex].amount = 0;
      creditor.amount = 0;
    }
  }
  debtors = debtors.filter((debtor) => debtor.amount > 0);
  creditors = creditors.filter((creditor) => creditor.amount > 0);

  // Remaining people still sum to zero, because every exact match removed
  // the same amount from both sides.
  const remaining = [
    ...debtors.map((debtor) => ({ id: debtor.id, amount: -debtor.amount })),
    ...creditors.map((creditor) => ({ id: creditor.id, amount: creditor.amount })),
  ].sort((a, b) => compareIds(a.id, b.id));

  // ---- Step 2: bitmask DP for up to 12 remaining people ------------------
  if (remaining.length > 0 && remaining.length <= 12) {
    const groups = partitionIntoZeroSumGroups(remaining);
    for (const group of groups) settleGreedily(group, transfers);
  } else if (remaining.length > 12) {
    // ---- Step 3: fallback for large groups ------------------------------
    settleGreedily(remaining, transfers);
  }

  // Sort the final list by sender then receiver (ids are already deterministic).
  // This does not change the plan; it only gives callers a stable order.
  transfers.sort(
    (a, b) => compareIds(a.from, b.from) || compareIds(a.to, b.to) || a.amount - b.amount,
  );

  verifyTransfers(entries, transfers);
  return transfers;
}
