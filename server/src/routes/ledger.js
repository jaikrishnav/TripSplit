// routes/ledger.js
// Mounted at /api/trips/:tripId. Handles balances, settlement plan,
// repayments, and the activity feed.

import { Router } from 'express';
import { asyncHandler } from '../errors.js';
import { parseUuidParam, parseWith, settlementCreateSchema } from '../lib/validation.js';
import {
  createSettlement,
  deleteSettlement,
  getBalances,
  getSettlementPlan,
  getTripActivity,
  listSettlements,
} from '../services/ledger.js';

const router = Router({ mergeParams: true });

router.get(
  '/balances',
  asyncHandler(async (req, res) => {
    const tripId = parseUuidParam(req.params.tripId, 'tripId');
    res.json(await getBalances(tripId));
  }),
);

router.get(
  '/settlement-plan',
  asyncHandler(async (req, res) => {
    const tripId = parseUuidParam(req.params.tripId, 'tripId');
    res.json(await getSettlementPlan(tripId));
  }),
);

router.get(
  '/settlements',
  asyncHandler(async (req, res) => {
    const tripId = parseUuidParam(req.params.tripId, 'tripId');
    const settlements = await listSettlements(tripId);
    res.json({ settlements });
  }),
);

router.post(
  '/settlements',
  asyncHandler(async (req, res) => {
    const tripId = parseUuidParam(req.params.tripId, 'tripId');
    const input = parseWith(settlementCreateSchema, req.body);
    const settlement = await createSettlement(tripId, input);
    res.status(201).json({ settlement });
  }),
);

router.delete(
  '/settlements/:settlementId',
  asyncHandler(async (req, res) => {
    const tripId = parseUuidParam(req.params.tripId, 'tripId');
    const settlementId = parseUuidParam(req.params.settlementId, 'settlementId');
    await deleteSettlement(tripId, settlementId);
    res.status(204).end();
  }),
);

router.get(
  '/activity',
  asyncHandler(async (req, res) => {
    const tripId = parseUuidParam(req.params.tripId, 'tripId');
    const activities = await getTripActivity(tripId, 20);
    res.json({ activities });
  }),
);

export default router;
