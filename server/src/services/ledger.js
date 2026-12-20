// services/ledger.js
// Balances, minimum-transfer plans, recorded repayments and the activity feed.
// Nothing here is cached: every call rebuilds the numbers from PostgreSQL rows.

import { query, withTransaction } from '../db.js';
import { AppError } from '../errors.js';
import { computeBalances } from '../lib/balances.js';
import { minimumTransfers } from '../lib/settle.js';
import {
  assertTripExists,
  getParticipantRows,
  lockTrip,
} from './trips.js';

const rootDb = { query };

function compareText(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function cleanText(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/**
 * Load everything balances need and run the pure balance builder.
 * Expenses are turned into { amount_paise, paid_by, shares: { id: paise } }.
 */
async function loadLedgerData(db, tripId) {
  const participants = await getParticipantRows(db, tripId);

  const expenseResult = await db.query(
    `SELECT id, paid_by, amount_paise::text AS amount_paise
     FROM expenses
     WHERE trip_id = $1`,
    [tripId],
  );

  const shareResult = await db.query(
    `SELECT es.expense_id, es.participant_id, es.share_paise::text AS share_paise
     FROM expense_shares es
     JOIN expenses e ON e.id = es.expense_id
     WHERE e.trip_id = $1`,
    [tripId],
  );

  const settlementResult = await db.query(
    `SELECT from_participant, to_participant, amount_paise::text AS amount_paise
     FROM settlements
     WHERE trip_id = $1
     ORDER BY paid_at ASC, id ASC`,
    [tripId],
  );

  const sharesByExpense = new Map();
  for (const row of shareResult.rows) {
    if (!sharesByExpense.has(row.expense_id)) sharesByExpense.set(row.expense_id, {});
    sharesByExpense.get(row.expense_id)[row.participant_id] = Number(row.share_paise);
  }

  const expenses = expenseResult.rows.map((row) => ({
    amount_paise: Number(row.amount_paise),
    paid_by: row.paid_by,
    shares: sharesByExpense.get(row.id) || {},
  }));

  const settlements = settlementResult.rows.map((row) => ({
    from_participant: row.from_participant,
    to_participant: row.to_participant,
    amount_paise: Number(row.amount_paise),
  }));

  const balances = computeBalances(participants, expenses, settlements);
  return { participants, balances, settlements };
}

/** GET /balances: raw net balances plus the effect of recorded repayments. */
export async function getBalances(tripId) {
  await assertTripExists(rootDb, tripId);
  const { balances } = await loadLedgerData(rootDb, tripId);
  return {
    totalSpentPaise: balances.totalSpentPaise,
    totalSettledPaise: balances.totalSettledPaise,
    perParticipant: balances.perParticipant,
  };
}

/**
 * GET /settlement-plan
 *
 * - `transfers` is the minimum-transfer plan for OUTSTANDING balances
 *   (after recorded repayments). These are the actions still left to do.
 * - `tracker` starts from the raw plan (before repayments) and marks each
 *   original suggested transfer as pending, partial or settled by matching
 *   recorded repayments with the same sender -> receiver pair.
 */
export async function getSettlementPlan(tripId) {
  await assertTripExists(rootDb, tripId);
  const { participants, balances, settlements } = await loadLedgerData(rootDb, tripId);

  const orderIndex = new Map(participants.map((person, index) => [person.id, index]));
  const peopleById = new Map(participants.map((person) => [person.id, person]));

  const sortByTripOrder = (transfers) =>
    [...transfers].sort(
      (a, b) =>
        orderIndex.get(a.from) - orderIndex.get(b.from) ||
        orderIndex.get(a.to) - orderIndex.get(b.to),
    );

  const publicPerson = (id) => {
    const person = peopleById.get(id);
    return { id: person.id, name: person.name, upi_id: person.upi_id };
  };

  // Plan 1: what is still outstanding after repayments. This drives "Mark as paid".
  const outstandingPlanRaw = minimumTransfers(
    balances.perParticipant.map((person) => ({ id: person.id, net: person.outstanding })),
  );
  const transfers = sortByTripOrder(outstandingPlanRaw).map((transfer) => ({
    from: publicPerson(transfer.from),
    to: publicPerson(transfer.to),
    amountPaise: transfer.amount,
  }));

  // Plan 2: the original minimum plan before any repayments. This drives progress.
  const rawPlan = minimumTransfers(
    balances.perParticipant.map((person) => ({ id: person.id, net: person.net })),
  );

  const paidByPair = new Map();
  for (const settlement of settlements) {
    const key = `${settlement.from_participant}->${settlement.to_participant}`;
    paidByPair.set(key, (paidByPair.get(key) || 0) + settlement.amount_paise);
  }

  const tracker = sortByTripOrder(rawPlan).map((transfer) => {
    const totalPaise = transfer.amount;
    const paidTotal = paidByPair.get(`${transfer.from}->${transfer.to}`) || 0;
    // Progress is capped at the original suggested amount. Extra money still
    // counts in the balances/outstanding plan (over-payment flips the balance).
    const paidPaise = Math.min(paidTotal, totalPaise);
    const remainingPaise = totalPaise - paidPaise;
    let status = 'pending';
    if (paidPaise >= totalPaise) status = 'settled';
    else if (paidPaise > 0) status = 'partial';

    return {
      from: publicPerson(transfer.from),
      to: publicPerson(transfer.to),
      totalPaise,
      paidPaise,
      remainingPaise,
      status,
    };
  });

  const outstandingTotalPaise = balances.perParticipant.reduce(
    (sum, person) => sum + (person.outstanding > 0 ? person.outstanding : 0),
    0,
  );

  return {
    transfers,
    tracker,
    allSettled: balances.perParticipant.every((person) => person.outstanding === 0),
    outstandingTotalPaise,
  };
}

// ---- Recorded repayments ---------------------------------------------------

function mapSettlement(row) {
  return {
    id: row.id,
    trip_id: row.trip_id,
    from_participant: row.from_participant,
    from_name: row.from_name,
    to_participant: row.to_participant,
    to_name: row.to_name,
    amount_paise: Number(row.amount_paise),
    note: row.note,
    paid_at: row.paid_at,
  };
}

const SETTLEMENT_SELECT = `
  SELECT
    s.id, s.trip_id,
    s.from_participant, sender.name AS from_name,
    s.to_participant, receiver.name AS to_name,
    s.amount_paise::text AS amount_paise,
    s.note, s.paid_at
  FROM settlements s
  JOIN participants sender ON sender.id = s.from_participant
  JOIN participants receiver ON receiver.id = s.to_participant
`;

export async function listSettlements(tripId) {
  await assertTripExists(rootDb, tripId);
  const result = await query(
    `${SETTLEMENT_SELECT} WHERE s.trip_id = $1 ORDER BY s.paid_at DESC, s.id DESC`,
    [tripId],
  );
  return result.rows.map(mapSettlement);
}

export async function createSettlement(tripId, input) {
  return withTransaction(async (client) => {
    await lockTrip(client, tripId);

    const peopleResult = await client.query(
      `SELECT id FROM participants
       WHERE trip_id = $1 AND id = ANY($2::uuid[])`,
      [tripId, [input.from_participant, input.to_participant]],
    );
    const foundIds = new Set(peopleResult.rows.map((row) => row.id));
    if (!foundIds.has(input.from_participant) || !foundIds.has(input.to_participant)) {
      throw new AppError(
        400,
        'INVALID_PARTICIPANT',
        'Both people in a repayment must be participants of this trip.',
      );
    }

    // Any positive amount is allowed: partial and over-payment both work.
    // The balances endpoint reinterprets an over-payment as a reversed debt.
    const inserted = await client.query(
      `INSERT INTO settlements (trip_id, from_participant, to_participant, amount_paise, note)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id`,
      [
        tripId,
        input.from_participant,
        input.to_participant,
        input.amount_paise,
        cleanText(input.note),
      ],
    );

    const result = await client.query(`${SETTLEMENT_SELECT} WHERE s.id = $1`, [
      inserted.rows[0].id,
    ]);
    return mapSettlement(result.rows[0]);
  });
}

export async function deleteSettlement(tripId, settlementId) {
  const result = await query(
    'DELETE FROM settlements WHERE id = $1 AND trip_id = $2 RETURNING id',
    [settlementId, tripId],
  );
  if (result.rowCount === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Repayment not found in this trip.');
  }
}

// ---- Activity feed ---------------------------------------------------------

function compareActivity(a, b) {
  const timeDifference = b.activity_at.getTime() - a.activity_at.getTime();
  if (timeDifference !== 0) return timeDifference;
  return compareText(a.id, b.id);
}

/**
 * Derive recent activity from expenses and repayments themselves.
 * An expense whose updated_at is newer than created_at counts as "edited".
 * There is no separate log table to get out of sync.
 */
async function readActivity({ tripId = null, limit = 15 }) {
  const expenseParams = [];
  let expenseWhere = '';
  if (tripId) {
    expenseParams.push(tripId);
    expenseWhere = 'WHERE e.trip_id = $1';
  }
  expenseParams.push(limit);
  const expenseLimit = `$${expenseParams.length}`;

  const expenseResult = await query(
    `SELECT
       e.id, e.trip_id, t.name AS trip_name, e.description,
       e.amount_paise::text AS amount_paise,
       payer.name AS actor_name,
       e.created_at, e.updated_at,
       (e.updated_at > e.created_at) AS was_edited
     FROM expenses e
     JOIN trips t ON t.id = e.trip_id
     JOIN participants payer ON payer.id = e.paid_by
     ${expenseWhere}
     ORDER BY GREATEST(e.created_at, e.updated_at) DESC, e.id DESC
     LIMIT ${expenseLimit}`,
    expenseParams,
  );

  const settlementParams = [];
  let settlementWhere = '';
  if (tripId) {
    settlementParams.push(tripId);
    settlementWhere = 'WHERE s.trip_id = $1';
  }
  settlementParams.push(limit);
  const settlementLimit = `$${settlementParams.length}`;

  const settlementResult = await query(
    `SELECT
       s.id, s.trip_id, t.name AS trip_name,
       s.amount_paise::text AS amount_paise,
       sender.name AS actor_name,
       receiver.name AS counterparty_name,
       s.paid_at
     FROM settlements s
     JOIN trips t ON t.id = s.trip_id
     JOIN participants sender ON sender.id = s.from_participant
     JOIN participants receiver ON receiver.id = s.to_participant
     ${settlementWhere}
     ORDER BY s.paid_at DESC, s.id DESC
     LIMIT ${settlementLimit}`,
    settlementParams,
  );

  const expenseActivities = expenseResult.rows.map((row) => {
    const wasEdited = row.was_edited === true;
    return {
      id: `expense:${row.id}`,
      type: wasEdited ? 'expense_edited' : 'expense_added',
      trip_id: row.trip_id,
      trip_name: row.trip_name,
      description: row.description,
      amount_paise: Number(row.amount_paise),
      actor_name: row.actor_name,
      counterparty_name: null,
      created_at: row.created_at,
      activity_at: wasEdited ? row.updated_at : row.created_at,
    };
  });

  const settlementActivities = settlementResult.rows.map((row) => ({
    id: `settlement:${row.id}`,
    type: 'settlement_recorded',
    trip_id: row.trip_id,
    trip_name: row.trip_name,
    description: null,
    amount_paise: Number(row.amount_paise),
    actor_name: row.actor_name,
    counterparty_name: row.counterparty_name,
    created_at: row.paid_at,
    activity_at: row.paid_at,
  }));

  return [...expenseActivities, ...settlementActivities]
    .sort(compareActivity)
    .slice(0, limit)
    .map(({ activity_at: _activityAt, ...activity }) => activity);
}

/** GET /trips/:tripId/activity */
export async function getTripActivity(tripId, limit = 20) {
  await assertTripExists(rootDb, tripId);
  return readActivity({ tripId, limit });
}

/** Used by the dashboard: one combined feed across all trips. */
export async function getRecentActivity(limit = 10, tripIds = null) {
  const activities = await readActivity({ tripId: null, limit: limit * 3 });
  const filtered = tripIds ? activities.filter((item) => tripIds.includes(item.trip_id)) : activities;
  return filtered.slice(0, limit);
}
