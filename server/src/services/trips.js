// services/trips.js
// Database work for trips and participants. Every multi-table write runs in
// a transaction. Trip rows are locked while people or expenses change, so two
// requests cannot create duplicate positions or leave partial data.

import { query, withTransaction } from '../db.js';
import { AppError } from '../errors.js';

// Trip summary columns used by list, get and update responses.
const TRIP_SUMMARY_SELECT = `
  SELECT
    t.id,
    t.name,
    t.description,
    t.created_at,
    (SELECT COUNT(*)::int FROM participants p WHERE p.trip_id = t.id) AS participant_count,
    COALESCE((SELECT SUM(e.amount_paise) FROM expenses e WHERE e.trip_id = t.id), 0)::text AS total_spent_paise,
    (SELECT COUNT(*)::int FROM expenses e WHERE e.trip_id = t.id) AS expense_count
  FROM trips t
`;

const PARTICIPANT_COLUMNS = 'id, trip_id, name, upi_id, position, created_at';

function mapTrip(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    created_at: row.created_at,
    participant_count: row.participant_count,
    total_spent_paise: Number(row.total_spent_paise), // BIGINT arrives as text
    expense_count: row.expense_count,
  };
}

function mapParticipant(row) {
  return {
    id: row.id,
    trip_id: row.trip_id,
    name: row.name,
    upi_id: row.upi_id,
    position: row.position,
    created_at: row.created_at,
  };
}

function cleanText(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

function cleanUpi(value) {
  return cleanText(value);
}

/** Throw a 404 unless the trip exists. `db` is a pool-like object with .query. */
export async function assertTripExists(db, tripId) {
  const result = await db.query('SELECT id FROM trips WHERE id = $1', [tripId]);
  if (result.rowCount === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Trip not found.');
  }
}

/** Lock a trip row for the rest of the current transaction. */
export async function lockTrip(client, tripId) {
  const result = await client.query('SELECT id FROM trips WHERE id = $1 FOR UPDATE', [tripId]);
  if (result.rowCount === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Trip not found.');
  }
}

/** Participants in canonical order: position, then id. Reused by all money math. */
export async function getParticipantRows(db, tripId) {
  const result = await db.query(
    `SELECT ${PARTICIPANT_COLUMNS}
     FROM participants
     WHERE trip_id = $1
     ORDER BY position ASC, id ASC`,
    [tripId],
  );
  return result.rows.map(mapParticipant);
}

export async function listTrips() {
  const result = await query(`${TRIP_SUMMARY_SELECT} ORDER BY t.created_at DESC, t.id DESC`);
  return result.rows.map(mapTrip);
}

export async function getTrip(tripId) {
  const tripResult = await query(`${TRIP_SUMMARY_SELECT} WHERE t.id = $1`, [tripId]);
  if (tripResult.rowCount === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Trip not found.');
  }
  const participants = await getParticipantRows({ query }, tripId);
  return { trip: mapTrip(tripResult.rows[0]), participants };
}

export async function createTrip(input) {
  const participants = input.participants || [];

  // Catch duplicate names in the request before opening a transaction.
  const seenNames = new Set();
  for (const participant of participants) {
    const key = participant.name.toLowerCase();
    if (seenNames.has(key)) {
      throw new AppError(
        409,
        'DUPLICATE_PARTICIPANT',
        `"${participant.name}" appears more than once. Use a different name for each person.`,
      );
    }
    seenNames.add(key);
  }

  return withTransaction(async (client) => {
    const tripResult = await client.query(
      `INSERT INTO trips (name, description)
       VALUES ($1, $2)
       RETURNING id, name, description, created_at`,
      [input.name, cleanText(input.description)],
    );
    const trip = tripResult.rows[0];

    const createdParticipants = [];
    for (let index = 0; index < participants.length; index += 1) {
      const participant = participants[index];
      const result = await client.query(
        `INSERT INTO participants (trip_id, name, upi_id, position)
         VALUES ($1, $2, $3, $4)
         RETURNING ${PARTICIPANT_COLUMNS}`,
        [trip.id, participant.name, cleanUpi(participant.upi_id), index],
      );
      createdParticipants.push(mapParticipant(result.rows[0]));
    }

    return {
      trip: {
        ...mapTrip({
          ...trip,
          participant_count: createdParticipants.length,
          total_spent_paise: '0',
          expense_count: 0,
        }),
      },
      participants: createdParticipants,
    };
  });
}

export async function updateTrip(tripId, input) {
  const result = await query(
    `UPDATE trips t
     SET name = COALESCE($2, t.name),
         description = CASE WHEN $3::boolean THEN $4 ELSE t.description END
     WHERE t.id = $1
     RETURNING t.id`,
    // $2 null means "keep the name". $3 says whether description was sent.
    [tripId, input.name ?? null, input.description !== undefined, cleanText(input.description)],
  );
  if (result.rowCount === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Trip not found.');
  }
  const updated = await getTrip(tripId);
  return updated;
}

export async function deleteTrip(tripId) {
  const result = await query('DELETE FROM trips WHERE id = $1 RETURNING id', [tripId]);
  if (result.rowCount === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Trip not found.');
  }
}

export async function addParticipant(tripId, input) {
  return withTransaction(async (client) => {
    await lockTrip(client, tripId);

    const name = input.name;
    const upiId = cleanUpi(input.upi_id);

    const duplicate = await client.query(
      'SELECT id FROM participants WHERE trip_id = $1 AND lower(name) = lower($2)',
      [tripId, name],
    );
    if (duplicate.rowCount > 0) {
      throw new AppError(
        409,
        'DUPLICATE_PARTICIPANT',
        `A participant named "${name}" already exists in this trip.`,
      );
    }

    const positionResult = await client.query(
      'SELECT COALESCE(MAX(position), -1) + 1 AS next_position FROM participants WHERE trip_id = $1',
      [tripId],
    );
    const position = Number(positionResult.rows[0].next_position);

    const inserted = await client.query(
      `INSERT INTO participants (trip_id, name, upi_id, position)
       VALUES ($1, $2, $3, $4)
       RETURNING ${PARTICIPANT_COLUMNS}`,
      [tripId, name, upiId, position],
    );
    return mapParticipant(inserted.rows[0]);
  });
}

export async function updateParticipant(tripId, participantId, input) {
  return withTransaction(async (client) => {
    await lockTrip(client, tripId);

    const existingResult = await client.query(
      `SELECT ${PARTICIPANT_COLUMNS}
       FROM participants
       WHERE id = $1 AND trip_id = $2
       FOR UPDATE`,
      [participantId, tripId],
    );
    if (existingResult.rowCount === 0) {
      throw new AppError(404, 'NOT_FOUND', 'Participant not found in this trip.');
    }
    const existing = existingResult.rows[0];

    const nextName = input.name !== undefined ? input.name : existing.name;
    const nextUpi = input.upi_id !== undefined ? cleanUpi(input.upi_id) : existing.upi_id;

    if (nextName.toLowerCase() !== existing.name.toLowerCase()) {
      const duplicate = await client.query(
        'SELECT id FROM participants WHERE trip_id = $1 AND lower(name) = lower($2) AND id <> $3',
        [tripId, nextName, participantId],
      );
      if (duplicate.rowCount > 0) {
        throw new AppError(
          409,
          'DUPLICATE_PARTICIPANT',
          `A participant named "${nextName}" already exists in this trip.`,
        );
      }
    }

    const updated = await client.query(
      `UPDATE participants
       SET name = $3, upi_id = $4
       WHERE id = $1 AND trip_id = $2
       RETURNING ${PARTICIPANT_COLUMNS}`,
      [participantId, tripId, nextName, nextUpi],
    );
    return mapParticipant(updated.rows[0]);
  });
}

export async function deleteParticipant(tripId, participantId) {
  return withTransaction(async (client) => {
    await lockTrip(client, tripId);

    const existing = await client.query(
      'SELECT id, name FROM participants WHERE id = $1 AND trip_id = $2 FOR UPDATE',
      [participantId, tripId],
    );
    if (existing.rowCount === 0) {
      throw new AppError(404, 'NOT_FOUND', 'Participant not found in this trip.');
    }

    // A person used by any expense or repayment must stay, so history keeps
    // its meaning. Renaming is always allowed. Unused people can be removed.
    const usage = await client.query(
      `SELECT
         (SELECT COUNT(*)::int FROM expenses WHERE paid_by = $1) AS paid_expenses,
         (SELECT COUNT(*)::int FROM expense_shares WHERE participant_id = $1) AS expense_shares,
         (SELECT COUNT(*)::int FROM expense_item_assignees WHERE participant_id = $1) AS item_assignees,
         (SELECT COUNT(*)::int FROM settlements
            WHERE from_participant = $1 OR to_participant = $1) AS settlements`,
      [participantId],
    );
    const counts = usage.rows[0];
    const totalUses =
      counts.paid_expenses + counts.expense_shares + counts.item_assignees + counts.settlements;

    if (totalUses > 0) {
      throw new AppError(
        409,
        'PARTICIPANT_IN_USE',
        `"${existing.rows[0].name}" is used in existing expenses or repayments, so they cannot be removed. Rename them instead, or delete the related records first.`,
        counts,
      );
    }

    await client.query('DELETE FROM participants WHERE id = $1 AND trip_id = $2', [
      participantId,
      tripId,
    ]);
  });
}
