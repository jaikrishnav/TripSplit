// scripts/seed.js
// Creates the official Arunachal demo trip through the same services used by
// the API. Usage: npm run seed (run npm run migrate first).

import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { closePool } from '../src/db.js';
import { createArunachalDemoTrip } from '../src/services/demo.js';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set. Add it to server/.env first.');
  }
  const result = await createArunachalDemoTrip();
  console.log(`Created "${result.trip.name}" (${result.trip.id})`);
  console.log(`Participants: ${result.participants.map((person) => person.name).join(', ')}`);
  console.log(`Expenses: ${result.expenses.length}, total Rs ${result.trip.total_spent_paise / 100}`);
  console.log('Open the app and select this trip to see the balances and settlement plan.');
}

main()
  .catch((error) => {
    if (error.code === '42P01') {
      console.error('Database tables are missing. Run "npm run migrate" first.');
    } else {
      console.error('Seed failed:', error.message);
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    await closePool();
  });
