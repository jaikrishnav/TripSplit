// components/CreateTripModal.jsx
// Create a trip with an optional starting list of people. Each person has a
// name and an optional UPI ID. Blank rows are ignored.

import { useRef, useState } from 'react';
import { AlertCircle, Loader2, Plus, Trash2, Users } from 'lucide-react';
import Modal from './Modal.jsx';
import { api } from '../lib/api.js';

let nextRowKey = 1;
function newEmptyRow() {
  const key = nextRowKey;
  nextRowKey += 1;
  return { key, name: '', upi_id: '' };
}

export default function CreateTripModal({ onClose, onCreated }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [rows, setRows] = useState(() => [newEmptyRow(), newEmptyRow()]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const errorRef = useRef(null);

  function updateRow(key, field, value) {
    setRows((previous) =>
      previous.map((row) => (row.key === key ? { ...row, [field]: value } : row)),
    );
  }

  function addRow() {
    setRows((previous) => [...previous, newEmptyRow()]);
  }

  function removeRow(key) {
    setRows((previous) => previous.filter((row) => row.key !== key));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Trip name is required.');
      return;
    }

    const filledRows = rows
      .map((row, index) => ({ ...row, index }))
      .filter((row) => row.name.trim() !== '' || row.upi_id.trim() !== '');

    const seen = new Set();
    const participants = [];
    for (const row of filledRows) {
      const personName = row.name.trim();
      if (!personName) {
        setError(`Add a name for participant ${row.index + 1}, or remove that row.`);
        return;
      }
      const key = personName.toLowerCase();
      if (seen.has(key)) {
        setError(`"${personName}" is listed more than once. Use a different name for each person.`);
        return;
      }
      seen.add(key);
      const upi = row.upi_id.trim();
      participants.push(upi ? { name: personName, upi_id: upi } : { name: personName });
    }

    const payload = { name: trimmedName, participants };
    if (description.trim()) payload.description = description.trim();

    setSubmitting(true);
    try {
      const result = await api.createTrip(payload);
      await onCreated(result);
    } catch (requestError) {
      setError(requestError.message);
      // On mobile, make sure the error message scrolls into view.
      window.setTimeout(() => errorRef.current?.scrollIntoView({ block: 'nearest' }), 0);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      onClose={() => {
        if (!submitting) onClose();
      }}
      title="Create a trip"
      description="Give it a name, then add the people travelling with you."
      size="lg"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" form="create-trip-form" className="btn btn-primary" disabled={submitting}>
            {submitting ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : null}
            {submitting ? 'Creating...' : 'Create trip'}
          </button>
        </div>
      }
    >
      <form id="create-trip-form" onSubmit={handleSubmit} className="space-y-5" noValidate>
        {error ? (
          <div
            ref={errorRef}
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800"
          >
            <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p className="leading-5">{error}</p>
          </div>
        ) : null}

        <div>
          <label htmlFor="trip-name" className="label">
            Trip name
          </label>
          <input
            id="trip-name"
            className="input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Arunachal Road Trip"
            maxLength={100}
            autoComplete="off"
            data-autofocus
            required
          />
        </div>

        <div>
          <label htmlFor="trip-description" className="label">
            Description <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <textarea
            id="trip-description"
            className="input min-h-[84px] resize-y"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="A short note about the trip"
            maxLength={500}
            rows={3}
          />
        </div>

        <section aria-labelledby="create-people-heading">
          <div className="mb-2 flex items-center justify-between gap-3">
            <div>
              <h3 id="create-people-heading" className="text-sm font-semibold text-navy">
                People <span className="font-normal text-slate-400">(optional)</span>
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">You can add or rename people later.</p>
            </div>
            <button type="button" className="btn btn-ghost px-3 text-brand-700 hover:bg-brand-50" onClick={addRow}>
              <Plus size={16} aria-hidden="true" />
              Add person
            </button>
          </div>

          {rows.length === 0 ? (
            <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center">
              <Users size={20} className="text-slate-400" aria-hidden="true" />
              <p className="mt-2 text-sm text-slate-500">
                No people added yet. You can also add them after creating the trip.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {rows.map((row, index) => (
                <div
                  key={row.key}
                  className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end sm:border-0 sm:p-0"
                >
                  <div>
                    <label htmlFor={`participant-name-${row.key}`} className="label">
                      Name
                    </label>
                    <input
                      id={`participant-name-${row.key}`}
                      className="input"
                      value={row.name}
                      onChange={(event) => updateRow(row.key, 'name', event.target.value)}
                      placeholder="e.g. Aarav"
                      maxLength={60}
                      autoComplete="off"
                    />
                  </div>
                  <div>
                    <label htmlFor={`participant-upi-${row.key}`} className="label">
                      UPI ID <span className="font-normal text-slate-400">(optional)</span>
                    </label>
                    <input
                      id={`participant-upi-${row.key}`}
                      className="input"
                      value={row.upi_id}
                      onChange={(event) => updateRow(row.key, 'upi_id', event.target.value)}
                      placeholder="name@bank"
                      maxLength={100}
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck="false"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeRow(row.key)}
                    className="btn btn-ghost justify-self-end px-3 text-slate-500 hover:bg-rose-50 hover:text-danger-600 sm:justify-self-auto"
                    aria-label={`Remove participant ${index + 1}`}
                  >
                    <Trash2 size={17} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </form>
    </Modal>
  );
}
