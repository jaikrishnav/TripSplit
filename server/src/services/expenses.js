// services/expenses.js
// Expense writes. The server is the only place that calculates shares.
// Creating, editing and deleting an expense all run inside a transaction and
// lock the trip, so balances never see a half-written bill.

import { query, withTransaction } from '../db.js';
import { AppError } from '../errors.js';
import {
  computeEqualShares,
  computeItemizedShares,
  computeSubsetShares,
} from '../lib/splits.js';
import {
  assertTripExists,
  getParticipantRows,
  lockTrip,
} from './trips.js';

// Adapter so shared helpers that expect `{ query }` can use the module query.
const rootDb = { query };

function compareText(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/** Sort selected ids by trip order (position, then id) and reject outsiders. */
function orderForTrip(ids, participantsById, fieldLabel) {
  for (const id of ids) {
    if (!participantsById.has(id)) {
      throw new AppError(
        400,
        'INVALID_PARTICIPANT',
        `${fieldLabel} includes someone who is not a participant of this trip.`,
      );
    }
  }
  return [...ids].sort((a, b) => {
    const personA = participantsById.get(a);
    const personB = participantsById.get(b);
    return personA.position - personB.position || compareText(a, b);
  });
}

/** Run a pure money function; convert its validation error into a 400. */
function calculate(buildShares) {
  try {
    return buildShares();
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(400, 'VALIDATION_ERROR', error.message);
  }
}

/**
 * Turn validated input into the exact rows that will be stored:
 * amount, per-person shares, and (for itemized bills) items + assignees.
 */
async function computeExpense(db, tripId, input, { requirePayer = true } = {}) {
  const participants = await getParticipantRows(db, tripId);
  if (participants.length === 0) {
    throw new AppError(
      400,
      'INVALID_PARTICIPANT',
      'Add at least one participant before adding an expense.',
    );
  }

  const participantsById = new Map(participants.map((person) => [person.id, person]));
  // Shares do not depend on who paid, so the live preview can skip the payer.
  if (requirePayer && !participantsById.has(input.paid_by)) {
    throw new AppError(400, 'INVALID_PARTICIPANT', 'The payer must be a participant of this trip.', {
      field: 'paid_by',
    });
  }

  let amountPaise;
  let shares;
  let computedItems = [];

  if (input.split_type === 'equal') {
    const allIds = participants.map((person) => person.id);

    // Equal means EVERYONE in the trip. No silent partial equal splits.
    const givenIds = input.participant_ids || [];
    const sameAsEveryone =
      givenIds.length === allIds.length && allIds.every((id) => givenIds.includes(id));
    if (!sameAsEveryone) {
      throw new AppError(
        400,
        'INVALID_PARTICIPANTS',
        'An equal split must include every participant in this trip. Use subset to choose specific people.',
      );
    }

    amountPaise = input.amount_paise;
    shares = calculate(() => computeEqualShares(amountPaise, allIds));
  } else if (input.split_type === 'subset') {
    // Only the chosen people share. The payer may be outside this list.
    const chosenIds = orderForTrip(input.participant_ids || [], participantsById, 'participant_ids');
    amountPaise = input.amount_paise;
    shares = calculate(() => computeSubsetShares(amountPaise, chosenIds));
  } else {
    // Itemized: order each item's assignees canonically, then let the pure
    // function add GST per item, split each item, and add up the bill.
    const orderedItems = (input.items || []).map((item) => ({
      name: item.name,
      base_paise: item.base_paise,
      gst_bps: item.gst_bps,
      assignee_ids: orderForTrip(
        item.assignee_ids,
        participantsById,
        `assignees for "${item.name}"`,
      ),
    }));

    const bill = calculate(() => computeItemizedShares(orderedItems));
    amountPaise = bill.total_paise;
    shares = bill.shares;
    computedItems = bill.items;
  }

  // One row per person in the split, in trip order. Zero shares are kept too
  // (for example 1 paisa split among 3 people gives 1, 0, 0). Keeping them
  // means editing an expense restores the exact chosen group.
  const shareRows = Object.entries(shares)
    .map(([participant_id, share_paise]) => ({ participant_id, share_paise }))
    .sort((a, b) => {
      const personA = participantsById.get(a.participant_id);
      const personB = participantsById.get(b.participant_id);
      return personA.position - personB.position || compareText(a.participant_id, b.participant_id);
      });

  return {
    description: input.description,
    amountPaise,
    paidBy: input.paid_by ?? null,
    splitType: input.split_type,
    expenseDate: input.expense_date ?? null,
    shares,
    shareRows,
    items: computedItems,
  };
}

/** Insert the share snapshot and the item/item-assignee snapshot. */
async function insertExpenseChildren(client, expenseId, computed) {
  for (const share of computed.shareRows) {
    await client.query(
      'INSERT INTO expense_shares (expense_id, participant_id, share_paise) VALUES ($1, $2, $3)',
      [expenseId, share.participant_id, share.share_paise],
    );
  }

  for (let index = 0; index < computed.items.length; index += 1) {
    const item = computed.items[index];
    const itemResult = await client.query(
      `INSERT INTO expense_items
         (expense_id, name, base_paise, gst_bps, tax_paise, total_paise, position)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        expenseId,
        item.name,
        item.base_paise,
        item.gst_bps,
        item.tax_paise,
        item.total_paise,
        index,
      ],
    );
    const itemId = itemResult.rows[0].id;

    for (const [participantId, sharePaise] of Object.entries(item.assignee_shares)) {
      await client.query(
        `INSERT INTO expense_item_assignees (item_id, participant_id, share_paise)
         VALUES ($1, $2, $3)`,
        [itemId, participantId, sharePaise],
      );
    }
  }
}

/** Read expenses with payer, shares and items in a fixed number of queries. */
async function fetchExpenses(db, tripId, expenseId = null) {
  const params = [tripId];
  let where = 'e.trip_id = $1';
  if (expenseId) {
    params.push(expenseId);
    where += ' AND e.id = $2';
  }

  const expenseResult = await db.query(
    `SELECT
       e.id, e.trip_id, e.description,
       e.amount_paise::text AS amount_paise,
       e.paid_by,
       payer.name AS paid_by_name,
       e.split_type,
       to_char(e.expense_date, 'YYYY-MM-DD') AS expense_date,
       e.created_at, e.updated_at
     FROM expenses e
     JOIN participants payer ON payer.id = e.paid_by
     WHERE ${where}
     ORDER BY e.expense_date DESC, e.created_at DESC, e.id DESC`,
    params,
  );

  if (expenseResult.rows.length === 0) return [];
  const expenseIds = expenseResult.rows.map((row) => row.id);

  const shareResult = await db.query(
    `SELECT
       es.expense_id, es.participant_id,
       p.name AS participant_name,
       es.share_paise::text AS share_paise
     FROM expense_shares es
     JOIN participants p ON p.id = es.participant_id
     WHERE es.expense_id = ANY($1::uuid[])
     ORDER BY p.position ASC, p.id ASC`,
    [expenseIds],
  );

  const itemResult = await db.query(
    `SELECT
       ei.id, ei.expense_id, ei.name,
       ei.base_paise::text AS base_paise,
       ei.gst_bps,
       ei.tax_paise::text AS tax_paise,
       ei.total_paise::text AS total_paise
     FROM expense_items ei
     WHERE ei.expense_id = ANY($1::uuid[])
     ORDER BY ei.position ASC, ei.id ASC`,
    [expenseIds],
  );

  const itemsById = new Map();
  for (const row of itemResult.rows) {
    itemsById.set(row.id, {
      id: row.id,
      expense_id: row.expense_id,
      name: row.name,
      base_paise: Number(row.base_paise),
      gst_bps: row.gst_bps,
      tax_paise: Number(row.tax_paise),
      total_paise: Number(row.total_paise),
      assignees: [],
    });
  }

  if (itemResult.rows.length > 0) {
    const itemIds = itemResult.rows.map((row) => row.id);
    const assigneeResult = await db.query(
      `SELECT
         eia.item_id, eia.participant_id,
         p.name AS participant_name,
         eia.share_paise::text AS share_paise
       FROM expense_item_assignees eia
       JOIN participants p ON p.id = eia.participant_id
       WHERE eia.item_id = ANY($1::uuid[])
       ORDER BY p.position ASC, p.id ASC`,
      [itemIds],
    );

    for (const row of assigneeResult.rows) {
      const item = itemsById.get(row.item_id);
      if (item) {
        item.assignees.push({
          participant_id: row.participant_id,
          participant_name: row.participant_name,
          share_paise: Number(row.share_paise),
        });
      }
    }
  }

  const sharesByExpense = new Map();
  for (const row of shareResult.rows) {
    if (!sharesByExpense.has(row.expense_id)) sharesByExpense.set(row.expense_id, []);
    sharesByExpense.get(row.expense_id).push({
      participant_id: row.participant_id,
      participant_name: row.participant_name,
      share_paise: Number(row.share_paise),
    });
  }

  const itemsByExpense = new Map();
  for (const item of itemsById.values()) {
    if (!itemsByExpense.has(item.expense_id)) itemsByExpense.set(item.expense_id, []);
    itemsByExpense.get(item.expense_id).push(item);
  }

  return expenseResult.rows.map((row) => ({
    id: row.id,
    trip_id: row.trip_id,
    description: row.description,
    amount_paise: Number(row.amount_paise),
    paid_by: row.paid_by,
    paid_by_name: row.paid_by_name,
    split_type: row.split_type,
    expense_date: row.expense_date,
    created_at: row.created_at,
    updated_at: row.updated_at,
    shares: sharesByExpense.get(row.id) || [],
    items: itemsByExpense.get(row.id) || [],
  }));
}

export async function listExpenses(tripId) {
  await assertTripExists(rootDb, tripId);
  return fetchExpenses(rootDb, tripId);
}

export async function getExpense(tripId, expenseId) {
  await assertTripExists(rootDb, tripId);
  const expenses = await fetchExpenses(rootDb, tripId, expenseId);
  if (expenses.length === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Expense not found in this trip.');
  }
  return expenses[0];
}

/** Authoritative live preview for the add/edit form. Same code as real writes. */
export async function previewExpense(tripId, input) {
  await assertTripExists(rootDb, tripId);
  const computed = await computeExpense(rootDb, tripId, input, { requirePayer: false });
  return {
    amount_paise: computed.amountPaise,
    shares: computed.shareRows,
  };
}

export async function createExpense(tripId, input) {
  return withTransaction(async (client) => {
    await lockTrip(client, tripId);
    const computed = await computeExpense(client, tripId, input);

    const inserted = await client.query(
      `INSERT INTO expenses (trip_id, description, amount_paise, paid_by, split_type, expense_date)
       VALUES ($1, $2, $3, $4, $5, COALESCE($6::date, CURRENT_DATE))
       RETURNING id`,
      [
        tripId,
        computed.description,
        computed.amountPaise,
        computed.paidBy,
        computed.splitType,
        computed.expenseDate,
      ],
    );
    const expenseId = inserted.rows[0].id;
    await insertExpenseChildren(client, expenseId, computed);

    const expenses = await fetchExpenses(client, tripId, expenseId);
    return expenses[0];
  });
}

export async function updateExpense(tripId, expenseId, input) {
  return withTransaction(async (client) => {
    await lockTrip(client, tripId);

    const existing = await client.query(
      'SELECT id FROM expenses WHERE id = $1 AND trip_id = $2 FOR UPDATE',
      [expenseId, tripId],
    );
    if (existing.rowCount === 0) {
      throw new AppError(404, 'NOT_FOUND', 'Expense not found in this trip.');
    }

    // Recompute everything from the new input. Old shares/items are replaced.
    const computed = await computeExpense(client, tripId, input);

    await client.query(
      `UPDATE expenses
       SET description = $3,
           amount_paise = $4,
           paid_by = $5,
           split_type = $6,
           expense_date = COALESCE($7::date, expense_date),
           updated_at = now()
       WHERE id = $1 AND trip_id = $2`,
      [
        expenseId,
        tripId,
        computed.description,
        computed.amountPaise,
        computed.paidBy,
        computed.splitType,
        computed.expenseDate,
      ],
    );

    await client.query('DELETE FROM expense_shares WHERE expense_id = $1', [expenseId]);
    // Deleting items also deletes their assignees (ON DELETE CASCADE).
    await client.query('DELETE FROM expense_items WHERE expense_id = $1', [expenseId]);
    await insertExpenseChildren(client, expenseId, computed);

    const expenses = await fetchExpenses(client, tripId, expenseId);
    return expenses[0];
  });
}

export async function deleteExpense(tripId, expenseId) {
  return withTransaction(async (client) => {
    await lockTrip(client, tripId);
    const result = await client.query(
      'DELETE FROM expenses WHERE id = $1 AND trip_id = $2 RETURNING id',
      [expenseId, tripId],
    );
    if (result.rowCount === 0) {
      throw new AppError(404, 'NOT_FOUND', 'Expense not found in this trip.');
    }
  });
}
