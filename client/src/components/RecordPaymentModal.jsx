// components/RecordPaymentModal.jsx
// Records a repayment for one suggested transfer. The amount is prefilled and
// editable, so partial payments (and deliberate over-payments) are allowed.

import { useState } from 'react';
import { AlertCircle, ArrowRight, Loader2 } from 'lucide-react';
import Modal from './Modal.jsx';
import Avatar from './Avatar.jsx';
import { api } from '../lib/api.js';
import { formatPaise, paiseToRupeeInput, parseRupeesToPaise } from '../lib/money.js';

export default function RecordPaymentModal({ target, tripId, onClose, onRecorded }) {
  const [amountInput, setAmountInput] = useState(paiseToRupeeInput(target.amountPaise));
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  let parsedPaise = null;
  let parseError = '';
  if (amountInput.trim() !== '') {
    try {
      parsedPaise = parseRupeesToPaise(amountInput);
    } catch (inputError) {
      parseError = inputError.message;
    }
  }

  let hint = null;
  if (parsedPaise !== null) {
    if (parsedPaise === target.amountPaise) {
      hint = {
        tone: 'neutral',
        text: 'This clears the suggested transfer in full.',
      };
    } else if (parsedPaise < target.amountPaise) {
      hint = {
        tone: 'amber',
        text: `Partial payment: ${formatPaise(target.amountPaise - parsedPaise)} will stay outstanding.`,
      };
    } else {
      hint = {
        tone: 'rose',
        text: `Overpayment: this is ${formatPaise(parsedPaise - target.amountPaise)} more than suggested. The extra amount flips the balance, and TripSplit will adjust the plan.`,
      };
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (amountInput.trim() === '') {
      setError('Enter an amount.');
      return;
    }
    if (parsedPaise === null) {
      setError(parseError || 'Enter a valid amount.');
      return;
    }

    const payload = {
      from_participant: target.from.id,
      to_participant: target.to.id,
      amount_paise: parsedPaise,
    };
    if (note.trim()) payload.note = note.trim();

    setSaving(true);
    try {
      await api.createSettlement(tripId, payload);
      await onRecorded();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  const hintClass =
    hint?.tone === 'amber'
      ? 'border-amber-200 bg-amber-50 text-amber-800'
      : hint?.tone === 'rose'
        ? 'border-rose-200 bg-rose-50 text-rose-800'
        : 'border-slate-200 bg-slate-50 text-slate-600';

  return (
    <Modal
      open
      onClose={() => {
        if (!saving) onClose();
      }}
      title="Record a repayment"
      description="Mark a suggested transfer as paid. Edit the amount for a partial payment."
      size="sm"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="record-payment-form" className="btn btn-primary" disabled={saving}>
            {saving ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : null}
            {saving ? 'Recording...' : 'Record payment'}
          </button>
        </div>
      }
    >
      <form id="record-payment-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800"
          >
            <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p className="leading-5">{error}</p>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 p-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar name={target.from.name} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-navy">{target.from.name}</p>
              <p className="text-[11px] text-slate-500">Pays</p>
            </div>
          </div>
          <ArrowRight size={18} className="shrink-0 text-slate-400" aria-hidden="true" />
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar name={target.to.name} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-navy">{target.to.name}</p>
              <p className="text-[11px] text-slate-500">Receives</p>
            </div>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="payment-amount" className="label mb-0">
              Amount paid (rupees)
            </label>
            <span className="text-xs text-slate-500 tabular-nums">
              Suggested: {formatPaise(target.amountPaise)}
            </span>
          </div>
          <div className="relative mt-1.5">
            <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center font-display text-base font-bold text-slate-400">
              ₹
            </span>
            <input
              id="payment-amount"
              className="input pl-8 font-display text-lg font-bold tabular-nums"
              value={amountInput}
              onChange={(event) => setAmountInput(event.target.value)}
              onFocus={(event) => event.target.select()}
              placeholder="0"
              inputMode="decimal"
              autoComplete="off"
              data-autofocus
              required
            />
          </div>
          {amountInput.trim() !== '' && parseError ? (
            <p className="mt-1.5 text-xs text-rose-600">{parseError}</p>
          ) : null}
        </div>

        {hint ? (
          <p className={`rounded-xl border px-3.5 py-3 text-xs leading-5 ${hintClass}`}>{hint.text}</p>
        ) : null}

        <div>
          <label htmlFor="payment-note" className="label">
            Note <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input
            id="payment-note"
            className="input"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="e.g. Paid by UPI"
            maxLength={200}
            autoComplete="off"
          />
        </div>
      </form>
    </Modal>
  );
}
