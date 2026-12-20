// balances.js
// Rebuilds every participant's balance from participants, expenses and
// recorded repayments. Pure function: no database access, no caching.
//
// Sign convention (used everywhere):
//   net > 0  -> the person should RECEIVE money
//   net < 0  -> the person OWES money
//   net = 0  -> the person is even
//
// Core meanings:
//   paid  = sum of amounts this person paid for expenses
//   share = sum of this person's shares across all expenses
//   net   = paid - share                  (the raw balance)
//
// Recorded repayments do not change who paid or who consumed. They change
// what is STILL owed. We track that separately:
//   settledSoFar = repayments this person sent MINUS repayments they received
//   outstanding  = net + settledSoFar
//
// Example: Diya's net is -874. She repays 300. Her settledSoFar is +300 and
// her outstanding is -574. The receiver's settledSoFar is -300 and their
// outstanding drops by 300. The settlement plan uses `outstanding`.

function assertInteger(value, label) {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`${label} must be an integer number of paise`);
  }
}

function sumValues(object) {
  return Object.values(object).reduce((total, value) => total + value, 0);
}

/**
 * @param {Array<{id: string, name?: string}>} participants
 * @param {Array<{amount_paise: number, paid_by: string, shares: Record<string, number>}>} expenses
 *   shares is a map: participant id -> share in paise.
 * @param {Array<{from_participant: string, to_participant: string, amount_paise: number}>} settlements
 * @returns {{
 *   totalSpentPaise: number,
 *   totalSettledPaise: number,
 *   perParticipant: Array<{
 *     id: string, name: string, paid: number, share: number, net: number,
 *     settledSoFar: number, outstanding: number
 *   }>
 * }}
 */
export function computeBalances(participants, expenses, settlements = []) {
  if (!Array.isArray(participants)) throw new Error('participants must be an array');

  // Insertion order of this Map is the display order (canonical participant order).
  const ledger = new Map();
  for (const participant of participants) {
    if (ledger.has(participant.id)) {
      throw new Error(`Duplicate participant id: ${participant.id}`);
    }
    ledger.set(participant.id, {
      id: participant.id,
      name: participant.name || '',
      paid: 0,
      share: 0,
      net: 0,
      settledSoFar: 0,
      outstanding: 0,
    });
  }

  let totalSpentPaise = 0;
  let totalPaidPaise = 0;
  let totalSharedPaise = 0;

  for (const expense of expenses) {
    const amountPaise = expense.amount_paise;
    assertInteger(amountPaise, 'expense amount');
    if (amountPaise <= 0) throw new Error('expense amount must be greater than zero');

    const payer = ledger.get(expense.paid_by);
    if (!payer) throw new Error(`Expense payer ${expense.paid_by} is not in this trip`);

    // Invariant 1: the stored shares must add up to the expense amount.
    const sharesSum = sumValues(expense.shares || {});
    if (sharesSum !== amountPaise) {
      throw new Error(
        `Expense share invariant failed: shares sum to ${sharesSum}, expected ${amountPaise}`,
      );
    }

    // What the payer actually spent.
    payer.paid += amountPaise;
    totalPaidPaise += amountPaise;

    // What each person consumed.
    for (const [participantId, sharePaise] of Object.entries(expense.shares || {})) {
      const person = ledger.get(participantId);
      if (!person) {
        throw new Error(`Share participant ${participantId} is not in this trip`);
      }
      assertInteger(sharePaise, 'share');
      if (sharePaise < 0) throw new Error('share cannot be negative');
      person.share += sharePaise;
      totalSharedPaise += sharePaise;
    }

    totalSpentPaise += amountPaise;
  }

  // Raw net balances: positive means the person gets money back.
  let netSum = 0;
  for (const person of ledger.values()) {
    person.net = person.paid - person.share;
    netSum += person.net;
  }

  // A repayment is money sent from a debtor to a creditor. It reduces what
  // the sender owes (net goes up) and reduces what the receiver is owed
  // (net goes down). We record the cumulative effect in settledSoFar.
  let totalSettledPaise = 0;
  let settledSum = 0;
  for (const settlement of settlements) {
    const amountPaise = settlement.amount_paise;
    assertInteger(amountPaise, 'repayment amount');
    if (amountPaise <= 0) throw new Error('repayment amount must be greater than zero');

    const from = ledger.get(settlement.from_participant);
    const to = ledger.get(settlement.to_participant);
    if (!from || !to) throw new Error('Repayment participant is not in this trip');
    if (from.id === to.id) throw new Error('A repayment needs two different people');

    from.settledSoFar += amountPaise;
    to.settledSoFar -= amountPaise;
    settledSum += amountPaise - amountPaise; // always zero, kept for clarity
    totalSettledPaise += amountPaise;
  }

  let outstandingSum = 0;
  for (const person of ledger.values()) {
    person.outstanding = person.net + person.settledSoFar;
    outstandingSum += person.outstanding;
  }

  // Invariants. If any of these fail, stored data is inconsistent.
  if (totalPaidPaise !== totalSpentPaise) {
    throw new Error('Balance invariant failed: total paid does not equal total spent');
  }
  if (totalSharedPaise !== totalSpentPaise) {
    throw new Error('Balance invariant failed: total shares do not equal total spent');
  }
  if (netSum !== 0) {
    throw new Error('Balance invariant failed: net balances do not sum to zero');
  }
  if (settledSum !== 0) {
    throw new Error('Balance invariant failed: settled amounts do not net to zero');
  }
  if (outstandingSum !== 0) {
    throw new Error('Balance invariant failed: outstanding balances do not sum to zero');
  }

  return {
    totalSpentPaise,
    totalSettledPaise,
    perParticipant: Array.from(ledger.values()).map((person) => ({ ...person })),
  };
}
