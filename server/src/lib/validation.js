// validation.js
// Zod schemas for every API input. Objects are .strict(), so unknown fields
// are rejected instead of silently ignored. Routes call parseWith(), which
// turns Zod issues into our consistent 400 error shape.

import { z } from 'zod';
import { AppError } from '../errors.js';
import { MAX_AMOUNT_PAISE } from './money.js';

const UPI_PATTERN = /^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9.-]{2,}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ---- Reusable fields -------------------------------------------------------

const uuidSchema = z.string().regex(UUID_PATTERN, 'Must be a valid UUID');

const textField = (label, maxLength) =>
  z
    .string({ invalid_type_error: `${label} must be text` })
    .trim()
    .min(1, `${label} is required`)
    .max(maxLength, `${label} must be at most ${maxLength} characters`);

const descriptionField = z
  .union([z.string().trim().max(500, 'Description must be at most 500 characters'), z.null()])
  .optional();

const upiField = z
  .union([
    z.string().trim().max(100, 'UPI ID must be at most 100 characters'),
    z.null(),
  ])
  .optional()
  .refine((value) => value == null || value === '' || UPI_PATTERN.test(value), {
    message: 'UPI ID must look like name@bank (letters, numbers, dot, dash or underscore before @)',
  });

const positivePaise = (label) =>
  z
    .number({ invalid_type_error: `${label} must be a number of paise` })
    .int(`${label} must be whole paise (no decimals)`)
    .positive(`${label} must be greater than zero`)
    .max(MAX_AMOUNT_PAISE, `${label} is above the supported maximum of Rs 100 crore`);

const gstBpsField = z
  .number({ invalid_type_error: 'GST must be a number in basis points' })
  .int('GST must be a whole number of basis points')
  .min(0, 'GST cannot be negative')
  .max(10000, 'GST cannot be more than 100%');

const participantIdsField = z
  .array(uuidSchema, { invalid_type_error: 'Participant ids must be an array' })
  .min(1, 'Choose at least one participant')
  .max(100, 'At most 100 participants are allowed')
  .refine((ids) => new Set(ids).size === ids.length, 'Participant ids must not contain duplicates');

const assigneeIdsField = z
  .array(uuidSchema, { invalid_type_error: 'Assignee ids must be an array' })
  .min(1, 'Choose at least one assignee for every item')
  .max(100, 'At most 100 assignees are allowed')
  .refine((ids) => new Set(ids).size === ids.length, 'Assignee ids must not contain duplicates');

function isRealIsoDate(value) {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

const isoDateField = z
  .string({ invalid_type_error: 'Date must be text in YYYY-MM-DD format' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format')
  .refine(isRealIsoDate, 'Date is not a real calendar date');

const hasAtLeastOneKey = (object) => Object.keys(object).length > 0;

// ---- Participants and trips ------------------------------------------------

const participantInputSchema = z
  .object({
    name: textField('Name', 60),
    upi_id: upiField,
  })
  .strict();

export const tripCreateSchema = z
  .object({
    name: textField('Trip name', 100),
    description: descriptionField,
    participants: z
      .array(participantInputSchema, { invalid_type_error: 'Participants must be an array' })
      .max(50, 'A trip can start with at most 50 participants')
      .optional(),
  })
  .strict();

export const tripUpdateSchema = z
  .object({
    name: textField('Trip name', 100).optional(),
    description: descriptionField,
  })
  .strict()
  .refine(hasAtLeastOneKey, 'Provide at least one field to update');

export const participantCreateSchema = participantInputSchema;

export const participantUpdateSchema = z
  .object({
    name: textField('Name', 60).optional(),
    upi_id: upiField,
  })
  .strict()
  .refine(hasAtLeastOneKey, 'Provide at least one field to update');

// ---- Expenses --------------------------------------------------------------

const expenseShapeFields = {
  split_type: z.enum(['equal', 'subset', 'itemized'], {
    errorMap: () => ({ message: 'Split type must be equal, subset or itemized' }),
  }),
  amount_paise: positivePaise('Amount').optional(),
  participant_ids: participantIdsField.optional(),
  items: z
    .array(
      z
        .object({
          name: textField('Item name', 100),
          base_paise: positivePaise('Item base price'),
          gst_bps: gstBpsField,
          assignee_ids: assigneeIdsField,
        })
        .strict(),
      { invalid_type_error: 'Items must be an array' },
    )
    .max(100, 'A bill can have at most 100 items')
    .optional(),
};

/**
 * Rules shared by create, update and preview:
 * - equal and subset need an amount and at least one participant
 * - itemized needs at least one item, and must omit amount_paise/participant_ids
 * - items are only allowed for itemized bills
 */
function checkExpenseShape(data, ctx) {
  if (data.split_type === 'itemized') {
    if (!data.items || data.items.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['items'],
        message: 'An itemized bill needs at least one item',
      });
    }
    if (data.amount_paise !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['amount_paise'],
        message: 'Omit amount_paise for itemized bills; the server adds up the items',
      });
    }
    if (data.participant_ids !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['participant_ids'],
        message: 'Omit participant_ids for itemized bills; use assignee_ids on each item',
      });
    }
  } else {
    if (data.amount_paise === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['amount_paise'],
        message: 'Amount is required for equal and subset splits',
      });
    }
    if (!data.participant_ids || data.participant_ids.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['participant_ids'],
        message: 'Choose at least one participant for equal and subset splits',
      });
    }
    if (data.items !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['items'],
        message: 'Items are only allowed for itemized bills',
      });
    }
  }
}

export const expenseCreateSchema = z
  .object({
    description: textField('Description', 200),
    paid_by: uuidSchema,
    ...expenseShapeFields,
    expense_date: isoDateField.optional(),
  })
  .strict()
  .superRefine(checkExpenseShape);

// Used by POST /expenses/preview. The client sends only what affects shares.
export const expensePreviewSchema = z
  .object({ ...expenseShapeFields })
  .strict()
  .superRefine(checkExpenseShape);

// ---- Repayments ------------------------------------------------------------

export const settlementCreateSchema = z
  .object({
    from_participant: uuidSchema,
    to_participant: uuidSchema,
    amount_paise: positivePaise('Repayment amount'),
    note: z
      .union([z.string().trim().max(200, 'Note must be at most 200 characters'), z.null()])
      .optional(),
  })
  .strict()
  .refine((data) => data.from_participant !== data.to_participant, {
    path: ['to_participant'],
    message: 'Choose two different people for a repayment',
  });

// ---- Helpers ---------------------------------------------------------------

/** Validate a body with a Zod schema or throw a clean 400 AppError. */
export function parseWith(schema, input) {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  const details = result.error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join('.') : '(body)',
    message: issue.message,
  }));

  throw new AppError(400, 'VALIDATION_ERROR', details[0]?.message || 'Invalid input.', details);
}

/** Validate a UUID route parameter or throw a clean 400 AppError. */
export function parseUuidParam(value, label = 'id') {
  const result = uuidSchema.safeParse(value);
  if (!result.success) {
    throw new AppError(400, 'VALIDATION_ERROR', `${label} must be a valid UUID.`);
  }
  return result.data;
}
