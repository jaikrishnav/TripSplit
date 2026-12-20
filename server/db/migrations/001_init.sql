-- TripSplit database schema (PostgreSQL / Supabase)
-- This migration is idempotent: it is safe to run again in the Supabase SQL editor.
-- All money columns are BIGINT paise. Never store fractional rupees.
-- IDs are UUIDs. gen_random_uuid() is built into PostgreSQL 13+.

-- ---------------------------------------------------------------------------
-- Trips and participants
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS trips (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL CHECK (length(btrim(name)) > 0),
  description text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS participants (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id     uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  name        text NOT NULL CHECK (length(btrim(name)) > 0),
  upi_id      text,
  position    integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Participant names are unique per trip, case-insensitively.
CREATE UNIQUE INDEX IF NOT EXISTS participants_trip_name_unique
  ON participants (trip_id, lower(name));
CREATE INDEX IF NOT EXISTS participants_trip_id_idx
  ON participants (trip_id);

-- ---------------------------------------------------------------------------
-- Expenses and their computed shares
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS expenses (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id       uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  description   text NOT NULL CHECK (length(btrim(description)) > 0),
  amount_paise  bigint NOT NULL CHECK (amount_paise > 0),
  -- Participant references are DEFERRABLE so deleting a whole trip can cascade
  -- through participants and expenses in one statement, then check at COMMIT.
  paid_by       uuid NOT NULL REFERENCES participants(id) DEFERRABLE INITIALLY DEFERRED,
  split_type    text NOT NULL CHECK (split_type IN ('equal', 'subset', 'itemized')),
  expense_date  date NOT NULL DEFAULT CURRENT_DATE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- Snapshot of what each participant owes for an expense.
-- One row per participant in the chosen split, including zero shares (kept so
-- editing restores the exact chosen group). Balances are always rebuilt from
-- these rows, so editing or deleting an expense stays consistent.
CREATE TABLE IF NOT EXISTS expense_shares (
  expense_id      uuid NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  participant_id  uuid NOT NULL REFERENCES participants(id) DEFERRABLE INITIALLY DEFERRED,
  share_paise     bigint NOT NULL CHECK (share_paise >= 0),
  PRIMARY KEY (expense_id, participant_id)
);

CREATE INDEX IF NOT EXISTS expenses_trip_id_idx ON expenses (trip_id);
CREATE INDEX IF NOT EXISTS expenses_paid_by_idx ON expenses (paid_by);
CREATE INDEX IF NOT EXISTS expense_shares_participant_id_idx ON expense_shares (participant_id);

-- ---------------------------------------------------------------------------
-- Itemized bills
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS expense_items (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id   uuid NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  name         text NOT NULL CHECK (length(btrim(name)) > 0),
  base_paise   bigint NOT NULL CHECK (base_paise > 0),
  gst_bps      integer NOT NULL CHECK (gst_bps BETWEEN 0 AND 10000),
  tax_paise    bigint NOT NULL CHECK (tax_paise >= 0),
  total_paise  bigint NOT NULL CHECK (total_paise > 0),
  position     integer NOT NULL DEFAULT 0,
  CHECK (total_paise = base_paise + tax_paise)
);

-- position keeps the bill rows in the order the user entered them.
-- The ALTER makes this migration safe on databases created before position existed.
ALTER TABLE expense_items ADD COLUMN IF NOT EXISTS position integer NOT NULL DEFAULT 0;

-- Snapshot of each item's assignees and their share of that item (tax included).
CREATE TABLE IF NOT EXISTS expense_item_assignees (
  item_id         uuid NOT NULL REFERENCES expense_items(id) ON DELETE CASCADE,
  participant_id  uuid NOT NULL REFERENCES participants(id) DEFERRABLE INITIALLY DEFERRED,
  share_paise     bigint NOT NULL CHECK (share_paise >= 0),
  PRIMARY KEY (item_id, participant_id)
);

CREATE INDEX IF NOT EXISTS expense_items_expense_id_idx ON expense_items (expense_id);
CREATE INDEX IF NOT EXISTS expense_item_assignees_participant_id_idx
  ON expense_item_assignees (participant_id);

-- ---------------------------------------------------------------------------
-- Recorded repayments (partial payments are allowed)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS settlements (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id           uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  from_participant  uuid NOT NULL REFERENCES participants(id) DEFERRABLE INITIALLY DEFERRED,
  to_participant    uuid NOT NULL REFERENCES participants(id) DEFERRABLE INITIALLY DEFERRED,
  amount_paise      bigint NOT NULL CHECK (amount_paise > 0),
  note              text,
  paid_at           timestamptz NOT NULL DEFAULT now(),
  CHECK (from_participant <> to_participant)
);

CREATE INDEX IF NOT EXISTS settlements_trip_id_idx ON settlements (trip_id);
CREATE INDEX IF NOT EXISTS settlements_pair_idx
  ON settlements (from_participant, to_participant);
CREATE INDEX IF NOT EXISTS settlements_to_participant_idx
  ON settlements (to_participant);
CREATE INDEX IF NOT EXISTS settlements_paid_at_idx ON settlements (paid_at);
