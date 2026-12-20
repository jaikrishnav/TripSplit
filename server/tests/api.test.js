// tests/api.test.js
// API-level tests against a REAL PostgreSQL database.
//
// Set TEST_DATABASE_URL to a development/test database and run `npm test`.
// Without TEST_DATABASE_URL this file is skipped so pure logic tests still
// pass on any machine. Never point TEST_DATABASE_URL at production data.
//
// The tests clean up every trip they create (by unique name prefix and id).

import 'dotenv/config';
import { after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import request from 'supertest';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeApi = testDatabaseUrl ? describe : describe.skip;

const runId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const prefix = `[test ${runId}] `;
const createdTripIds = new Set();
const demoBaseline = new Set();

let app;
let query;
let closePool;
let demo = null; // { tripId, idsByName } from the official demo test

if (testDatabaseUrl) {
  // db.js reads DATABASE_URL lazily, so setting it before the first request is enough.
  process.env.DATABASE_URL = testDatabaseUrl;
  process.env.NODE_ENV = 'test';

  const [{ createApp }, db] = await Promise.all([
    import('../src/app.js'),
    import('../src/db.js'),
  ]);
  app = createApp();
  query = db.query;
  closePool = db.closePool;

  // Make sure the schema exists. The migration is idempotent.
  const migration = readFileSync(new URL('../db/migrations/001_init.sql', import.meta.url), 'utf8');
  await query(migration);

  // Remember demo trips that already existed before this test run.
  const existingDemo = await query("SELECT id FROM trips WHERE name = 'Arunachal Road Trip (Demo)'");
  for (const row of existingDemo.rows) demoBaseline.add(row.id);
}

after(async () => {
  if (!testDatabaseUrl) return;

  try {
    // Remove only trips created by this run.
    await query('DELETE FROM trips WHERE name LIKE $1', [`${prefix}%`]);
    for (const tripId of createdTripIds) {
      await query('DELETE FROM trips WHERE id = $1', [tripId]);
    }
    const demoTrips = await query("SELECT id FROM trips WHERE name = 'Arunachal Road Trip (Demo)'");
    for (const row of demoTrips.rows) {
      if (!demoBaseline.has(row.id)) await query('DELETE FROM trips WHERE id = $1', [row.id]);
    }
  } finally {
    await closePool();
  }
});

function uniqueTripName(label) {
  return `${prefix}${label}`;
}

async function createTestTrip(label = 'Trip', participantNames = ['Asha', 'Bala', 'Chetan']) {
  const response = await request(app)
    .post('/api/trips')
    .send({
      name: uniqueTripName(label),
      participants: participantNames.map((name) => ({ name })),
    });
  assert.equal(response.status, 201, JSON.stringify(response.body));
  createdTripIds.add(response.body.trip.id);
  return response.body;
}

function idMap(participants) {
  return Object.fromEntries(participants.map((person) => [person.name, person.id]));
}

function shareMap(expense) {
  return Object.fromEntries(expense.shares.map((share) => [share.participant_name, share.share_paise]));
}

function peopleByName(balancesBody) {
  return Object.fromEntries(balancesBody.perParticipant.map((person) => [person.name, person]));
}

function transferView(plan) {
  return plan.transfers.map((transfer) => `${transfer.from.name}->${transfer.to.name}:${transfer.amountPaise}`);
}

function trackerView(plan) {
  return plan.tracker.map(
    (item) => `${item.from.name}->${item.to.name}:${item.status}:${item.paidPaise}/${item.totalPaise}`,
  );
}

describeApi('TripSplit API (real PostgreSQL)', () => {
  it('GET /api/health reports a connected database with helmet headers', async () => {
    const response = await request(app).get('/api/health');
    assert.equal(response.status, 200);
    assert.equal(response.body.status, 'ok');
    assert.equal(response.body.database, 'connected');
    assert.equal(response.headers['x-content-type-options'], 'nosniff');
    assert.equal(response.headers['x-powered-by'], undefined);
  });

  // -------------------------------------------------------------------------
  // MANDATORY ACCEPTANCE TEST: THE OFFICIAL ARUNACHAL EXAMPLE (API LEVEL)
  // -------------------------------------------------------------------------
  it('official Arunachal demo: creates the trip through normal services and returns exact numbers', async () => {
    const created = await request(app).post('/api/demo/arunachal');
    assert.equal(created.status, 201, JSON.stringify(created.body));

    const { trip, participants, expenses: createdExpenses } = created.body;
    createdTripIds.add(trip.id);
    demo = { tripId: trip.id, idsByName: idMap(participants) };

    // Trip and people
    assert.equal(trip.name, 'Arunachal Road Trip (Demo)');
    assert.equal(trip.total_spent_paise, 241000);
    assert.equal(trip.participant_count, 4);
    assert.equal(trip.expense_count, 3);
    assert.deepEqual(participants.map((person) => person.name), ['Aarav', 'Bhavya', 'Charan', 'Diya']);
    assert.equal(createdExpenses.length, 3);

    // Expenses: newest first, with payer, split type, shares and items
    const listResponse = await request(app).get(`/api/trips/${trip.id}/expenses`);
    assert.equal(listResponse.status, 200);
    assert.equal(listResponse.body.expenses.length, 3);
    const byDescription = Object.fromEntries(
      listResponse.body.expenses.map((expense) => [expense.description, expense]),
    );

    const momos = byDescription['Roadside Momos'];
    assert.equal(momos.amount_paise, 40000);
    assert.equal(momos.split_type, 'equal');
    assert.equal(momos.paid_by_name, 'Aarav');
    assert.deepEqual(shareMap(momos), { Aarav: 10000, Bhavya: 10000, Charan: 10000, Diya: 10000 });
    assert.deepEqual(momos.items, []);

    const cab = byDescription['Shared Sumo Cab'];
    assert.equal(cab.amount_paise, 90000);
    assert.equal(cab.split_type, 'subset');
    assert.equal(cab.paid_by_name, 'Bhavya');
    assert.deepEqual(shareMap(cab), { Bhavya: 30000, Charan: 30000, Diya: 30000 });
    assert.equal(shareMap(cab).Aarav, undefined);

    const restaurant = byDescription['Bomdila Restaurant'];
    assert.equal(restaurant.amount_paise, 111000);
    assert.equal(restaurant.split_type, 'itemized');
    assert.equal(restaurant.paid_by_name, 'Charan');
    assert.deepEqual(shareMap(restaurant), {
      Aarav: 21200,
      Bhavya: 21200,
      Charan: 21200,
      Diya: 47400,
    });
    assert.deepEqual(
      restaurant.items.map((item) => [item.name, item.base_paise, item.gst_bps, item.tax_paise, item.total_paise]),
      [
        ['Thukpa', 60000, 500, 3000, 63000],
        ['Special Platter', 40000, 1800, 7200, 47200],
        ['Bottled Water', 800, 0, 0, 800],
      ],
    );
    assert.deepEqual(
      Object.fromEntries(restaurant.items[0].assignees.map((a) => [a.participant_name, a.share_paise])),
      { Aarav: 21000, Bhavya: 21000, Charan: 21000 },
    );
    assert.deepEqual(
      Object.fromEntries(restaurant.items[1].assignees.map((a) => [a.participant_name, a.share_paise])),
      { Diya: 47200 },
    );
    assert.deepEqual(
      Object.fromEntries(restaurant.items[2].assignees.map((a) => [a.participant_name, a.share_paise])),
      { Aarav: 200, Bhavya: 200, Charan: 200, Diya: 200 },
    );

    // Balances
    const balancesResponse = await request(app).get(`/api/trips/${trip.id}/balances`);
    assert.equal(balancesResponse.status, 200);
    assert.equal(balancesResponse.body.totalSpentPaise, 241000);
    const expected = {
      Aarav: { paid: 40000, share: 31200, net: 8800 },
      Bhavya: { paid: 90000, share: 61200, net: 28800 },
      Charan: { paid: 111000, share: 61200, net: 49800 },
      Diya: { paid: 0, share: 87400, net: -87400 },
    };
    assert.deepEqual(balancesResponse.body.perParticipant.map((person) => person.name), [
      'Aarav',
      'Bhavya',
      'Charan',
      'Diya',
    ]);
    for (const person of balancesResponse.body.perParticipant) {
      assert.deepEqual(
        {
          paid: person.paid,
          share: person.share,
          net: person.net,
          settledSoFar: person.settledSoFar,
          outstanding: person.outstanding,
        },
        { ...expected[person.name], settledSoFar: 0, outstanding: expected[person.name].net },
      );
    }
    assert.equal(
      balancesResponse.body.perParticipant.reduce((sum, person) => sum + person.net, 0),
      0,
    );

    // Minimum-transfer plan on outstanding balances
    const planResponse = await request(app).get(`/api/trips/${trip.id}/settlement-plan`);
    assert.equal(planResponse.status, 200);
    const plan = planResponse.body;
    assert.equal(plan.allSettled, false);
    assert.equal(plan.outstandingTotalPaise, 87400);
    assert.deepEqual(transferView(plan), [
      'Diya->Aarav:8800',
      'Diya->Bhavya:28800',
      'Diya->Charan:49800',
    ]);
    assert.deepEqual(plan.tracker, [
      {
        from: { id: demo.idsByName.Diya, name: 'Diya', upi_id: 'diya@demo' },
        to: { id: demo.idsByName.Aarav, name: 'Aarav', upi_id: 'aarav@demo' },
        totalPaise: 8800,
        paidPaise: 0,
        remainingPaise: 8800,
        status: 'pending',
      },
      {
        from: { id: demo.idsByName.Diya, name: 'Diya', upi_id: 'diya@demo' },
        to: { id: demo.idsByName.Bhavya, name: 'Bhavya', upi_id: 'bhavya@demo' },
        totalPaise: 28800,
        paidPaise: 0,
        remainingPaise: 28800,
        status: 'pending',
      },
      {
        from: { id: demo.idsByName.Diya, name: 'Diya', upi_id: 'diya@demo' },
        to: { id: demo.idsByName.Charan, name: 'Charan', upi_id: 'charan@demo' },
        totalPaise: 49800,
        paidPaise: 0,
        remainingPaise: 49800,
        status: 'pending',
      },
    ]);

    // Activity: three expense_added entries
    const activityResponse = await request(app).get(`/api/trips/${trip.id}/activity`);
    assert.equal(activityResponse.status, 200);
    assert.equal(activityResponse.body.activities.length, 3);
    assert.ok(activityResponse.body.activities.every((item) => item.type === 'expense_added'));
  });

  it('partial repayments update outstanding balances, tracker status, undo and over-payment', async () => {
    assert.ok(demo, 'The demo test must run first');
    const { tripId, idsByName } = demo;
    const settlementUrl = `/api/trips/${tripId}/settlements`;
    const diya = idsByName.Diya;
    const aarav = idsByName.Aarav;
    const bhavya = idsByName.Bhavya;
    const charan = idsByName.Charan;

    // 1. Partial: Diya pays Rs 300 of the Rs 498 she owes Charan.
    const partial = await request(app)
      .post(settlementUrl)
      .send({ from_participant: diya, to_participant: charan, amount_paise: 30000, note: 'First UPI transfer' });
    assert.equal(partial.status, 201, JSON.stringify(partial.body));
    assert.equal(partial.body.settlement.amount_paise, 30000);
    assert.equal(partial.body.settlement.from_name, 'Diya');
    assert.equal(partial.body.settlement.to_name, 'Charan');

    let balances = (await request(app).get(`/api/trips/${tripId}/balances`)).body;
    let people = peopleByName(balances);
    assert.equal(people.Diya.net, -87400);
    assert.equal(people.Diya.settledSoFar, 30000);
    assert.equal(people.Diya.outstanding, -57400);
    assert.equal(people.Charan.outstanding, 19800);
    assert.equal(people.Charan.settledSoFar, -30000);
    assert.equal(people.Aarav.outstanding, 8800);
    assert.equal(people.Bhavya.outstanding, 28800);
    assert.equal(balances.totalSettledPaise, 30000);
    assert.equal(balances.perParticipant.reduce((sum, person) => sum + person.outstanding, 0), 0);

    let plan = (await request(app).get(`/api/trips/${tripId}/settlement-plan`)).body;
    assert.equal(plan.allSettled, false);
    assert.equal(plan.outstandingTotalPaise, 57400);
    assert.deepEqual(transferView(plan), [
      'Diya->Aarav:8800',
      'Diya->Bhavya:28800',
      'Diya->Charan:19800',
    ]);
    assert.deepEqual(trackerView(plan), [
      'Diya->Aarav:pending:0/8800',
      'Diya->Bhavya:pending:0/28800',
      'Diya->Charan:partial:30000/49800',
    ]);
    assert.equal(plan.tracker[2].remainingPaise, 19800);

    // 2. Pay the remaining Rs 198 to Charan -> that tracked transfer is settled.
    const second = await request(app)
      .post(settlementUrl)
      .send({ from_participant: diya, to_participant: charan, amount_paise: 19800 });
    assert.equal(second.status, 201);

    plan = (await request(app).get(`/api/trips/${tripId}/settlement-plan`)).body;
    assert.deepEqual(transferView(plan), ['Diya->Aarav:8800', 'Diya->Bhavya:28800']);
    assert.deepEqual(trackerView(plan), [
      'Diya->Aarav:pending:0/8800',
      'Diya->Bhavya:pending:0/28800',
      'Diya->Charan:settled:49800/49800',
    ]);
    assert.equal(plan.allSettled, false);

    // 3. Pay everyone else -> everything is settled.
    const payAarav = await request(app)
      .post(settlementUrl)
      .send({ from_participant: diya, to_participant: aarav, amount_paise: 8800 });
    assert.equal(payAarav.status, 201);
    const payBhavya = await request(app)
      .post(settlementUrl)
      .send({ from_participant: diya, to_participant: bhavya, amount_paise: 28800, note: 'Cash' });
    assert.equal(payBhavya.status, 201);

    plan = (await request(app).get(`/api/trips/${tripId}/settlement-plan`)).body;
    assert.equal(plan.allSettled, true);
    assert.equal(plan.outstandingTotalPaise, 0);
    assert.deepEqual(plan.transfers, []);
    assert.ok(plan.tracker.every((item) => item.status === 'settled' && item.remainingPaise === 0));

    balances = (await request(app).get(`/api/trips/${tripId}/balances`)).body;
    assert.ok(balances.perParticipant.every((person) => person.outstanding === 0));
    assert.equal(balances.totalSpentPaise, 241000);
    assert.equal(balances.totalSettledPaise, 87400);

    // History is newest first and includes notes.
    let history = (await request(app).get(settlementUrl)).body.settlements;
    assert.equal(history.length, 4);
    assert.equal(history[0].note, 'Cash');
    assert.equal(history[3].note, 'First UPI transfer');

    // Activity now contains repayments as well as expenses.
    const activity = (await request(app).get(`/api/trips/${tripId}/activity`)).body.activities;
    assert.equal(activity.filter((item) => item.type === 'settlement_recorded').length, 4);
    assert.ok(activity.some((item) => item.counterparty_name === 'Bhavya' && item.amount_paise === 28800));

    // 4. Undo the Rs 288 payment to Bhavya -> one transfer is pending again.
    const undo = await request(app).delete(`${settlementUrl}/${payBhavya.body.settlement.id}`);
    assert.equal(undo.status, 204);
    plan = (await request(app).get(`/api/trips/${tripId}/settlement-plan`)).body;
    assert.equal(plan.allSettled, false);
    assert.deepEqual(transferView(plan), ['Diya->Bhavya:28800']);
    assert.deepEqual(trackerView(plan), [
      'Diya->Aarav:settled:8800/8800',
      'Diya->Bhavya:pending:0/28800',
      'Diya->Charan:settled:49800/49800',
    ]);

    // 5. Over-payment: Diya sends Bhavya Rs 300 instead of Rs 288.
    //    Rs 12 extra flips the balance: now Bhavya owes Diya Rs 12.
    const overpay = await request(app)
      .post(settlementUrl)
      .send({ from_participant: diya, to_participant: bhavya, amount_paise: 30000, note: 'Rounded up' });
    assert.equal(overpay.status, 201);

    balances = (await request(app).get(`/api/trips/${tripId}/balances`)).body;
    people = peopleByName(balances);
    assert.equal(people.Diya.outstanding, 1200);
    assert.equal(people.Bhavya.outstanding, -1200);
    assert.equal(balances.perParticipant.reduce((sum, person) => sum + person.outstanding, 0), 0);

    plan = (await request(app).get(`/api/trips/${tripId}/settlement-plan`)).body;
    assert.equal(plan.allSettled, false);
    assert.equal(plan.outstandingTotalPaise, 1200);
    assert.deepEqual(transferView(plan), ['Bhavya->Diya:1200']);
    // Progress on the original transfer is capped at 100%, so it shows settled.
    assert.equal(plan.tracker[1].status, 'settled');
    assert.equal(plan.tracker[1].paidPaise, 28800);

    // Undo the over-payment so the demo trip ends fully settled and clean.
    const undoOverpay = await request(app).delete(`${settlementUrl}/${overpay.body.settlement.id}`);
    assert.equal(undoOverpay.status, 204);

    // Validation on repayments
    const zero = await request(app)
      .post(settlementUrl)
      .send({ from_participant: diya, to_participant: bhavya, amount_paise: 0 });
    assert.equal(zero.status, 400);
    assert.equal(zero.body.error.code, 'VALIDATION_ERROR');

    const samePerson = await request(app)
      .post(settlementUrl)
      .send({ from_participant: diya, to_participant: diya, amount_paise: 100 });
    assert.equal(samePerson.status, 400);

    const outsider = await request(app)
      .post(settlementUrl)
      .send({
        from_participant: diya,
        to_participant: '00000000-0000-4000-8000-000000000000',
        amount_paise: 100,
      });
    assert.equal(outsider.status, 400);
    assert.equal(outsider.body.error.code, 'INVALID_PARTICIPANT');

    // Deleting the same repayment twice gives a clean 404.
    const undoAgain = await request(app).delete(`${settlementUrl}/${overpay.body.settlement.id}`);
    assert.equal(undoAgain.status, 404);
    assert.equal(undoAgain.body.error.code, 'NOT_FOUND');
  });

  it('trip and participant CRUD, validation failures, odd paise, preview and subset with a non-paying participant', async () => {
    const tripName = uniqueTripName('Lifecycle');
    const created = await request(app)
      .post('/api/trips')
      .send({
        name: tripName,
        description: 'Goa planning',
        participants: [
          { name: 'Asha', upi_id: 'asha@okaxis' },
          { name: 'Bala' },
          { name: 'Chetan' },
        ],
      });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    createdTripIds.add(created.body.trip.id);
    const tripId = created.body.trip.id;
    assert.deepEqual(created.body.trip, {
      id: tripId,
      name: tripName,
      description: 'Goa planning',
      created_at: created.body.trip.created_at,
      participant_count: 3,
      total_spent_paise: 0,
      expense_count: 0,
    });
    const ids = idMap(created.body.participants);

    // PATCH trip
    const renamed = await request(app)
      .patch(`/api/trips/${tripId}`)
      .send({ name: uniqueTripName('Lifecycle renamed'), description: 'Goa in December' });
    assert.equal(renamed.status, 200);
    assert.equal(renamed.body.trip.name, uniqueTripName('Lifecycle renamed'));
    assert.equal(renamed.body.trip.description, 'Goa in December');
    assert.equal(renamed.body.participants.length, 3);

    // Validation failures for trips and participants
    const emptyPatch = await request(app).patch(`/api/trips/${tripId}`).send({});
    assert.equal(emptyPatch.status, 400);
    assert.equal(emptyPatch.body.error.code, 'VALIDATION_ERROR');

    const unknownTripField = await request(app)
      .post('/api/trips')
      .send({ name: uniqueTripName('Bad'), unknown_field: true });
    assert.equal(unknownTripField.status, 400);
    assert.equal(unknownTripField.body.error.code, 'VALIDATION_ERROR');
    assert.ok(unknownTripField.body.error.details.some((item) => item.field === '(body)'));

    const duplicateInCreate = await request(app)
      .post('/api/trips')
      .send({ name: uniqueTripName('Dup'), participants: [{ name: 'Asha' }, { name: 'asha' }] });
    assert.equal(duplicateInCreate.status, 409);
    assert.equal(duplicateInCreate.body.error.code, 'DUPLICATE_PARTICIPANT');

    // Participants: add, duplicate, invalid UPI, rename, conflict, delete unused
    const added = await request(app)
      .post(`/api/trips/${tripId}/participants`)
      .send({ name: 'Dev', upi_id: 'dev@okhdfcbank' });
    assert.equal(added.status, 201);
    assert.equal(added.body.participant.position, 3);
    const devId = added.body.participant.id;

    const duplicateAdd = await request(app)
      .post(`/api/trips/${tripId}/participants`)
      .send({ name: 'dev' });
    assert.equal(duplicateAdd.status, 409);
    assert.equal(duplicateAdd.body.error.code, 'DUPLICATE_PARTICIPANT');

    const badUpi = await request(app)
      .patch(`/api/trips/${tripId}/participants/${devId}`)
      .send({ upi_id: 'not-a-upi' });
    assert.equal(badUpi.status, 400);

    const renamedPerson = await request(app)
      .patch(`/api/trips/${tripId}/participants/${devId}`)
      .send({ name: 'Devika', upi_id: 'devika@okicici' });
    assert.equal(renamedPerson.status, 200);
    assert.equal(renamedPerson.body.participant.name, 'Devika');
    assert.equal(renamedPerson.body.participant.upi_id, 'devika@okicici');
    assert.equal(renamedPerson.body.participant.position, 3);

    const duplicateRename = await request(app)
      .patch(`/api/trips/${tripId}/participants/${devId}`)
      .send({ name: 'asha' });
    assert.equal(duplicateRename.status, 409);
    assert.equal(duplicateRename.body.error.code, 'DUPLICATE_PARTICIPANT');

    const deletedUnused = await request(app).delete(`/api/trips/${tripId}/participants/${devId}`);
    assert.equal(deletedUnused.status, 204);
    const afterDelete = (await request(app).get(`/api/trips/${tripId}`)).body.participants;
    assert.deepEqual(afterDelete.map((person) => person.name), ['Asha', 'Bala', 'Chetan']);

    // ---- Expense validation failures --------------------------------------
    const allThree = [ids.Asha, ids.Bala, ids.Chetan];
    const validEqual = {
      description: 'Dinner',
      amount_paise: 10000,
      paid_by: ids.Asha,
      split_type: 'equal',
      participant_ids: allThree,
    };

    const zeroAmount = await request(app)
      .post(`/api/trips/${tripId}/expenses`)
      .send({ ...validEqual, amount_paise: 0 });
    assert.equal(zeroAmount.status, 400);
    assert.equal(zeroAmount.body.error.code, 'VALIDATION_ERROR');
    assert.ok(zeroAmount.body.error.details.some((item) => item.field === 'amount_paise'));

    const negativeAmount = await request(app)
      .post(`/api/trips/${tripId}/expenses`)
      .send({ ...validEqual, amount_paise: -500 });
    assert.equal(negativeAmount.status, 400);

    const decimalAmount = await request(app)
      .post(`/api/trips/${tripId}/expenses`)
      .send({ ...validEqual, amount_paise: 100.5 });
    assert.equal(decimalAmount.status, 400);

    const noParticipants = await request(app)
      .post(`/api/trips/${tripId}/expenses`)
      .send({ ...validEqual, participant_ids: [] });
    assert.equal(noParticipants.status, 400);

    const unknownExpenseField = await request(app)
      .post(`/api/trips/${tripId}/expenses`)
      .send({ ...validEqual, extra_money: 1 });
    assert.equal(unknownExpenseField.status, 400);
    assert.equal(unknownExpenseField.body.error.code, 'VALIDATION_ERROR');

    const payerNotInTrip = await request(app)
      .post(`/api/trips/${tripId}/expenses`)
      .send({ ...validEqual, paid_by: '00000000-0000-4000-8000-000000000000' });
    assert.equal(payerNotInTrip.status, 400);
    assert.equal(payerNotInTrip.body.error.code, 'INVALID_PARTICIPANT');

    const equalNotEveryone = await request(app)
      .post(`/api/trips/${tripId}/expenses`)
      .send({ ...validEqual, participant_ids: [ids.Asha, ids.Bala] });
    assert.equal(equalNotEveryone.status, 400);
    assert.equal(equalNotEveryone.body.error.code, 'INVALID_PARTICIPANTS');

    const wrongShape = await request(app)
      .post(`/api/trips/${tripId}/expenses`)
      .send({ ...validEqual, split_type: 'itemized' });
    assert.equal(wrongShape.status, 400);

    // ---- Odd paise: Rs 100 among 3 -> 3334, 3333, 3333 --------------------
    const dinnerResponse = await request(app)
      .post(`/api/trips/${tripId}/expenses`)
      .send(validEqual);
    assert.equal(dinnerResponse.status, 201, JSON.stringify(dinnerResponse.body));
    const dinner = dinnerResponse.body.expense;
    assert.equal(dinner.amount_paise, 10000);
    assert.deepEqual(shareMap(dinner), { Asha: 3334, Bala: 3333, Chetan: 3333 });
    assert.equal(dinner.expense_date.length, 10);

    let balances = (await request(app).get(`/api/trips/${tripId}/balances`)).body;
    assert.equal(balances.totalSpentPaise, 10000);
    let people = peopleByName(balances);
    assert.equal(people.Asha.net, 6666);
    assert.equal(people.Bala.net, -3333);
    assert.equal(people.Chetan.net, -3333);

    let plan = (await request(app).get(`/api/trips/${tripId}/settlement-plan`)).body;
    assert.deepEqual(transferView(plan), ['Bala->Asha:3333', 'Chetan->Asha:3333']);

    // Trip list shows aggregate stats.
    const trips = (await request(app).get('/api/trips')).body.trips;
    const listRow = trips.find((trip) => trip.id === tripId);
    assert.equal(listRow.participant_count, 3);
    assert.equal(listRow.expense_count, 1);
    assert.equal(listRow.total_spent_paise, 10000);

    // ---- Preview and subset: payer Asha is NOT in the subset --------------
    const previewBody = {
      split_type: 'subset',
      amount_paise: 50001,
      participant_ids: [ids.Chetan, ids.Bala], // deliberately unsorted
    };
    const preview = await request(app).post(`/api/trips/${tripId}/expenses/preview`).send(previewBody);
    assert.equal(preview.status, 200);
    assert.equal(preview.body.amount_paise, 50001);
    // Canonical order is Bala (position 1) then Chetan (position 2): Bala gets the spare paisa.
    assert.deepEqual(preview.body.shares, [
      { participant_id: ids.Bala, share_paise: 25001 },
      { participant_id: ids.Chetan, share_paise: 25000 },
    ]);

    const cabResponse = await request(app)
      .post(`/api/trips/${tripId}/expenses`)
      .send({
        description: 'Shared cab',
        split_type: 'subset',
        amount_paise: 50001,
        paid_by: ids.Asha,
        participant_ids: [ids.Chetan, ids.Bala],
        expense_date: '2026-12-18',
      });
    assert.equal(cabResponse.status, 201, JSON.stringify(cabResponse.body));
    const cab = cabResponse.body.expense;
    assert.equal(cab.paid_by, ids.Asha);
    assert.equal(cab.expense_date, '2026-12-18');
    assert.deepEqual(shareMap(cab), { Bala: 25001, Chetan: 25000 });
    assert.equal(cab.split_type, 'subset');

    balances = (await request(app).get(`/api/trips/${tripId}/balances`)).body;
    people = peopleByName(balances);
    assert.equal(balances.totalSpentPaise, 60001);
    assert.equal(people.Asha.paid, 60001);
    assert.equal(people.Asha.share, 3334);
    assert.equal(people.Asha.net, 56667);
    assert.equal(people.Bala.share, 28334);
    assert.equal(people.Bala.net, -28334);
    assert.equal(people.Chetan.net, -28333);
    assert.equal(balances.perParticipant.reduce((sum, person) => sum + person.net, 0), 0);

    // A participant used in expenses cannot be deleted, but can be renamed.
    const deleteInUse = await request(app).delete(`/api/trips/${tripId}/participants/${ids.Bala}`);
    assert.equal(deleteInUse.status, 409);
    assert.equal(deleteInUse.body.error.code, 'PARTICIPANT_IN_USE');
    assert.match(deleteInUse.body.error.message, /cannot be removed/i);

    const renameInUse = await request(app)
      .patch(`/api/trips/${tripId}/participants/${ids.Bala}`)
      .send({ name: 'Balaji' });
    assert.equal(renameInUse.status, 200);
    const reread = (await request(app).get(`/api/trips/${tripId}/expenses`)).body.expenses;
    const cabAgain = reread.find((expense) => expense.id === cab.id);
    assert.ok(cabAgain.shares.some((share) => share.participant_name === 'Balaji' && share.share_paise === 25001));

    // Delete the trip: cascades everything, then reads return 404.
    const deleteTrip = await request(app).delete(`/api/trips/${tripId}`);
    assert.equal(deleteTrip.status, 204);
    const gone = await request(app).get(`/api/trips/${tripId}`);
    assert.equal(gone.status, 404);
    assert.equal(gone.body.error.code, 'NOT_FOUND');
    const deleteAgain = await request(app).delete(`/api/trips/${tripId}`);
    assert.equal(deleteAgain.status, 404);
    createdTripIds.delete(tripId);
  });

  it('editing and deleting an expense recalculates balances, items and plan', async () => {
    const { trip, participants } = await createTestTrip('Edit and delete');
    const tripId = trip.id;
    const ids = idMap(participants);

    // 1. Create: Rs 100 equal among 3, paid by Asha.
    const created = await request(app)
      .post(`/api/trips/${tripId}/expenses`)
      .send({
        description: 'Dinner',
        amount_paise: 10000,
        paid_by: ids.Asha,
        split_type: 'equal',
        participant_ids: [ids.Asha, ids.Bala, ids.Chetan],
      });
    assert.equal(created.status, 201);
    const expenseId = created.body.expense.id;

    // 2. Edit amount and payer: Rs 120 among 3, paid by Bala.
    const edited = await request(app)
      .put(`/api/trips/${tripId}/expenses/${expenseId}`)
      .send({
        description: 'Dinner (edited)',
        amount_paise: 12000,
        paid_by: ids.Bala,
        split_type: 'equal',
        participant_ids: [ids.Asha, ids.Bala, ids.Chetan],
      });
    assert.equal(edited.status, 200, JSON.stringify(edited.body));
    assert.equal(edited.body.expense.id, expenseId);
    assert.equal(edited.body.expense.amount_paise, 12000);
    assert.equal(edited.body.expense.paid_by_name, 'Bala');
    assert.deepEqual(shareMap(edited.body.expense), { Asha: 4000, Bala: 4000, Chetan: 4000 });
    assert.ok(new Date(edited.body.expense.updated_at) >= new Date(edited.body.expense.created_at));

    let balances = (await request(app).get(`/api/trips/${tripId}/balances`)).body;
    let people = peopleByName(balances);
    assert.equal(balances.totalSpentPaise, 12000);
    assert.equal(people.Asha.net, -4000);
    assert.equal(people.Bala.net, 8000);
    assert.equal(people.Chetan.net, -4000);
    let plan = (await request(app).get(`/api/trips/${tripId}/settlement-plan`)).body;
    assert.deepEqual(transferView(plan), ['Asha->Bala:4000', 'Chetan->Bala:4000']);

    // 3. Edit to an itemized bill: two items with different GST rates.
    //    Momos: 1000 + 5% (50) = 1050 -> Asha 525, Bala 525
    //    Tea:    333 + 18% (60) =  393 -> Bala 197, Chetan 196
    const itemizedBody = {
      description: 'Cafe bill',
      paid_by: ids.Asha,
      split_type: 'itemized',
      items: [
        { name: 'Momos', base_paise: 1000, gst_bps: 500, assignee_ids: [ids.Asha, ids.Bala] },
        { name: 'Tea', base_paise: 333, gst_bps: 1800, assignee_ids: [ids.Bala, ids.Chetan] },
      ],
    };
    const itemized = await request(app)
      .put(`/api/trips/${tripId}/expenses/${expenseId}`)
      .send(itemizedBody);
    assert.equal(itemized.status, 200, JSON.stringify(itemized.body));
    const bill = itemized.body.expense;
    assert.equal(bill.id, expenseId);
    assert.equal(bill.amount_paise, 1443);
    assert.equal(bill.split_type, 'itemized');
    assert.equal(bill.paid_by_name, 'Asha');
    assert.deepEqual(shareMap(bill), { Asha: 525, Bala: 722, Chetan: 196 });

    assert.deepEqual(
      bill.items.map((item) => [item.name, item.base_paise, item.gst_bps, item.tax_paise, item.total_paise]),
      [
        ['Momos', 1000, 500, 50, 1050],
        ['Tea', 333, 1800, 60, 393],
      ],
    );
    assert.deepEqual(
      Object.fromEntries(bill.items[0].assignees.map((a) => [a.participant_name, a.share_paise])),
      { Asha: 525, Bala: 525 },
    );
    assert.deepEqual(
      Object.fromEntries(bill.items[1].assignees.map((a) => [a.participant_name, a.share_paise])),
      { Bala: 197, Chetan: 196 },
    );

    balances = (await request(app).get(`/api/trips/${tripId}/balances`)).body;
    people = peopleByName(balances);
    assert.equal(balances.totalSpentPaise, 1443);
    assert.equal(people.Asha.paid, 1443);
    assert.equal(people.Asha.share, 525);
    assert.equal(people.Asha.net, 918);
    assert.equal(people.Bala.net, -722);
    assert.equal(people.Chetan.net, -196);
    assert.equal(balances.perParticipant.reduce((sum, person) => sum + person.net, 0), 0);

    plan = (await request(app).get(`/api/trips/${tripId}/settlement-plan`)).body;
    assert.deepEqual(transferView(plan), ['Bala->Asha:722', 'Chetan->Asha:196']);

    // The activity feed marks the expense as edited.
    const activity = (await request(app).get(`/api/trips/${tripId}/activity`)).body.activities;
    assert.ok(activity.some((item) => item.type === 'expense_edited' && item.id === `expense:${expenseId}`));

    // 4. Delete the expense -> balances and plan reset.
    const removed = await request(app).delete(`/api/trips/${tripId}/expenses/${expenseId}`);
    assert.equal(removed.status, 204);
    const list = (await request(app).get(`/api/trips/${tripId}/expenses`)).body.expenses;
    assert.equal(list.length, 0);

    balances = (await request(app).get(`/api/trips/${tripId}/balances`)).body;
    assert.equal(balances.totalSpentPaise, 0);
    assert.ok(balances.perParticipant.every((person) => person.paid === 0 && person.share === 0 && person.net === 0));
    plan = (await request(app).get(`/api/trips/${tripId}/settlement-plan`)).body;
    assert.equal(plan.allSettled, true);
    assert.deepEqual(plan.transfers, []);

    const deleteAgain = await request(app).delete(`/api/trips/${tripId}/expenses/${expenseId}`);
    assert.equal(deleteAgain.status, 404);
    assert.equal(deleteAgain.body.error.code, 'NOT_FOUND');
  });

  it('returns consistent JSON errors for bad ids, unknown trips, unknown routes and bad JSON', async () => {
    const badUuid = await request(app).get('/api/trips/not-a-uuid');
    assert.equal(badUuid.status, 400);
    assert.equal(badUuid.body.error.code, 'VALIDATION_ERROR');

    const missingTrip = await request(app).get('/api/trips/00000000-0000-4000-8000-000000000000');
    assert.equal(missingTrip.status, 404);
    assert.equal(missingTrip.body.error.code, 'NOT_FOUND');

    const missingExpenses = await request(app).get(
      '/api/trips/00000000-0000-4000-8000-000000000000/expenses',
    );
    assert.equal(missingExpenses.status, 404);

    const missingBalances = await request(app).get(
      '/api/trips/00000000-0000-4000-8000-000000000000/balances',
    );
    assert.equal(missingBalances.status, 404);

    const unknownRoute = await request(app).get('/api/does-not-exist');
    assert.equal(unknownRoute.status, 404);
    assert.equal(unknownRoute.body.error.code, 'NOT_FOUND');

    const badJson = await request(app)
      .post('/api/trips')
      .set('Content-Type', 'application/json')
      .send('{"name": "broken"');
    assert.equal(badJson.status, 400);
    assert.equal(badJson.body.error.code, 'INVALID_JSON');
  });
});
