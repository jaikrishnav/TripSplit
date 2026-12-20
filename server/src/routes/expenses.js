// routes/expenses.js
// Mounted at /api/trips/:tripId/expenses (mergeParams gives us tripId).

import { Router } from 'express';
import { asyncHandler } from '../errors.js';
import {
  expenseCreateSchema,
  expensePreviewSchema,
  parseUuidParam,
  parseWith,
} from '../lib/validation.js';
import {
  createExpense,
  deleteExpense,
  getExpense,
  listExpenses,
  previewExpense,
  updateExpense,
} from '../services/expenses.js';

const router = Router({ mergeParams: true });

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const tripId = parseUuidParam(req.params.tripId, 'tripId');
    const expenses = await listExpenses(tripId);
    res.json({ expenses });
  }),
);

// Live preview for the add/edit form. It uses the same share functions as a
// real write, so the preview can never disagree with the saved expense.
router.post(
  '/preview',
  asyncHandler(async (req, res) => {
    const tripId = parseUuidParam(req.params.tripId, 'tripId');
    const input = parseWith(expensePreviewSchema, req.body);
    res.json(await previewExpense(tripId, input));
  }),
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const tripId = parseUuidParam(req.params.tripId, 'tripId');
    const input = parseWith(expenseCreateSchema, req.body);
    const expense = await createExpense(tripId, input);
    res.status(201).json({ expense });
  }),
);

router.get(
  '/:expenseId',
  asyncHandler(async (req, res) => {
    const tripId = parseUuidParam(req.params.tripId, 'tripId');
    const expenseId = parseUuidParam(req.params.expenseId, 'expenseId');
    const expense = await getExpense(tripId, expenseId);
    res.json({ expense });
  }),
);

router.put(
  '/:expenseId',
  asyncHandler(async (req, res) => {
    const tripId = parseUuidParam(req.params.tripId, 'tripId');
    const expenseId = parseUuidParam(req.params.expenseId, 'expenseId');
    const input = parseWith(expenseCreateSchema, req.body);
    const expense = await updateExpense(tripId, expenseId, input);
    res.json({ expense });
  }),
);

router.delete(
  '/:expenseId',
  asyncHandler(async (req, res) => {
    const tripId = parseUuidParam(req.params.tripId, 'tripId');
    const expenseId = parseUuidParam(req.params.expenseId, 'expenseId');
    await deleteExpense(tripId, expenseId);
    res.status(204).end();
  }),
);

export default router;
