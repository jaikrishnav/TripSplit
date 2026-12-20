// routes/demo.js
// POST /api/demo/arunachal: creates the official worked-example trip.

import { Router } from 'express';
import { asyncHandler } from '../errors.js';
import { createArunachalDemoTrip } from '../services/demo.js';

const router = Router();

router.post(
  '/arunachal',
  asyncHandler(async (req, res) => {
    const result = await createArunachalDemoTrip();
    res.status(201).json(result);
  }),
);

export default router;
