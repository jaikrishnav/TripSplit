// services/demo.js
// The official Arunachal worked example. This does NOT insert rows directly:
// it validates the same payloads and calls the same createTrip/createExpense
// services as normal API requests. One code path, one set of math.

import { AppError } from '../errors.js';
import {
  expenseCreateSchema,
  parseWith,
  tripCreateSchema,
} from '../lib/validation.js';
import { createExpense } from './expenses.js';
import { createTrip, deleteTrip, getTrip } from './trips.js';

const DEMO_TRIP = {
  name: 'Arunachal Road Trip (Demo)',
  description: 'The official worked example: 4 friends, 3 expenses, 3 transfers.',
  participants: [
    { name: 'Aarav', upi_id: 'aarav@demo' },
    { name: 'Bhavya', upi_id: 'bhavya@demo' },
    { name: 'Charan', upi_id: 'charan@demo' },
    { name: 'Diya', upi_id: 'diya@demo' },
  ],
};

// All amounts are integer paise. Rupees x 100 = paise.
const DEMO_EXPENSES = [
  {
    description: 'Roadside Momos',
    split_type: 'equal',
    amount_paise: 40000, // Rs 400
    paid_by: 'Aarav',
    participant_names: ['Aarav', 'Bhavya', 'Charan', 'Diya'],
  },
  {
    description: 'Shared Sumo Cab',
    split_type: 'subset',
    amount_paise: 90000, // Rs 900
    paid_by: 'Bhavya',
    participant_names: ['Bhavya', 'Charan', 'Diya'],
  },
  {
    description: 'Bomdila Restaurant',
    split_type: 'itemized',
    paid_by: 'Charan',
    items: [
      {
        name: 'Thukpa',
        base_paise: 60000, // Rs 600 + 5% GST = Rs 630
        gst_bps: 500,
        assignee_names: ['Aarav', 'Bhavya', 'Charan'],
      },
      {
        name: 'Special Platter',
        base_paise: 40000, // Rs 400 + 18% GST = Rs 472
        gst_bps: 1800,
        assignee_names: ['Diya'],
      },
      {
        name: 'Bottled Water',
        base_paise: 800, // Rs 8 + 0% GST = Rs 8
        gst_bps: 0,
        assignee_names: ['Aarav', 'Bhavya', 'Charan', 'Diya'],
      },
    ],
  },
];

function buildExpenseBody(definition, participantIdsByName) {
  const idOf = (name) => {
    const id = participantIdsByName.get(name.toLowerCase());
    if (!id) throw new Error(`Demo participant not found: ${name}`);
    return id;
  };

  const base = {
    description: definition.description,
    paid_by: idOf(definition.paid_by),
    split_type: definition.split_type,
  };

  if (definition.split_type === 'itemized') {
    return {
      ...base,
      items: definition.items.map((item) => ({
        name: item.name,
        base_paise: item.base_paise,
        gst_bps: item.gst_bps,
        assignee_ids: item.assignee_names.map(idOf),
      })),
    };
  }

  return {
    ...base,
    amount_paise: definition.amount_paise,
    participant_ids: definition.participant_names.map(idOf),
  };
}

/**
 * Create the worked-example trip and its three expenses.
 * If anything fails halfway, the new trip is deleted so no partial demo remains.
 */
export async function createArunachalDemoTrip() {
  // Validate through the exact same schema as POST /api/trips.
  const tripInput = parseWith(tripCreateSchema, DEMO_TRIP);
  const created = await createTrip(tripInput);

  try {
    const participantIdsByName = new Map(
      created.participants.map((participant) => [participant.name.toLowerCase(), participant.id]),
    );

    const expenses = [];
    for (const definition of DEMO_EXPENSES) {
      // Validate through the exact same schema as POST /api/trips/:id/expenses.
      const body = buildExpenseBody(definition, participantIdsByName);
      const input = parseWith(expenseCreateSchema, body);
      expenses.push(await createExpense(created.trip.id, input));
    }

    const full = await getTrip(created.trip.id);
    return { trip: full.trip, participants: full.participants, expenses };
  } catch (error) {
    // Best-effort cleanup, then surface the original problem.
    try {
      await deleteTrip(created.trip.id);
    } catch {
      // Ignore cleanup errors.
    }
    if (error instanceof AppError) throw error;
    throw error;
  }
}
