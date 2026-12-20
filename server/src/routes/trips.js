// routes/trips.js
// /api/trips and /api/trips/:tripId/participants

import { Router } from 'express';
import { asyncHandler } from '../errors.js';
import {
  parseUuidParam,
  parseWith,
  participantCreateSchema,
  participantUpdateSchema,
  tripCreateSchema,
  tripUpdateSchema,
} from '../lib/validation.js';
import {
  addParticipant,
  createTrip,
  deleteParticipant,
  deleteTrip,
  getTrip,
  listTrips,
  updateParticipant,
  updateTrip,
} from '../services/trips.js';

const router = Router();

router.get(
  '/',
  asyncHandler(async (req, res) => {
    res.json({ trips: await listTrips() });
  }),
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const input = parseWith(tripCreateSchema, req.body);
    const result = await createTrip(input);
    res.status(201).json(result);
  }),
);

router.get(
  '/:tripId',
  asyncHandler(async (req, res) => {
    const tripId = parseUuidParam(req.params.tripId, 'tripId');
    res.json(await getTrip(tripId));
  }),
);

router.patch(
  '/:tripId',
  asyncHandler(async (req, res) => {
    const tripId = parseUuidParam(req.params.tripId, 'tripId');
    const input = parseWith(tripUpdateSchema, req.body);
    res.json(await updateTrip(tripId, input));
  }),
);

router.delete(
  '/:tripId',
  asyncHandler(async (req, res) => {
    const tripId = parseUuidParam(req.params.tripId, 'tripId');
    await deleteTrip(tripId);
    res.status(204).end();
  }),
);

// ---- Participants ----------------------------------------------------------

router.post(
  '/:tripId/participants',
  asyncHandler(async (req, res) => {
    const tripId = parseUuidParam(req.params.tripId, 'tripId');
    const input = parseWith(participantCreateSchema, req.body);
    const participant = await addParticipant(tripId, input);
    res.status(201).json({ participant });
  }),
);

router.patch(
  '/:tripId/participants/:participantId',
  asyncHandler(async (req, res) => {
    const tripId = parseUuidParam(req.params.tripId, 'tripId');
    const participantId = parseUuidParam(req.params.participantId, 'participantId');
    const input = parseWith(participantUpdateSchema, req.body);
    const participant = await updateParticipant(tripId, participantId, input);
    res.json({ participant });
  }),
);

router.delete(
  '/:tripId/participants/:participantId',
  asyncHandler(async (req, res) => {
    const tripId = parseUuidParam(req.params.tripId, 'tripId');
    const participantId = parseUuidParam(req.params.participantId, 'participantId');
    await deleteParticipant(tripId, participantId);
    res.status(204).end();
  }),
);

export default router;
