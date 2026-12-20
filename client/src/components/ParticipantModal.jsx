// components/ParticipantModal.jsx
// Add a person or edit an existing person's name and UPI ID.

import { useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import Modal from './Modal.jsx';
import { api } from '../lib/api.js';

export default function ParticipantModal({ tripId, participant, onClose, onSaved }) {
  const isEdit = Boolean(participant);
  const [name, setName] = useState(participant?.name || '');
  const [upiId, setUpiId] = useState(participant?.upi_id || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Name is required.');
      return;
    }

    const payload = { name: trimmedName, upi_id: upiId.trim() || null };

    setSaving(true);
    try {
      let result;
      if (isEdit) {
        result = await api.updateParticipant(tripId, participant.id, payload);
      } else {
        result = await api.addParticipant(tripId, payload);
      }
      await onSaved(result.participant, isEdit ? 'edit' : 'add');
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={() => {
        if (!saving) onClose();
      }}
      title={isEdit ? 'Edit person' : 'Add a person'}
      description={
        isEdit
          ? 'Rename this person or update their UPI ID. Their history stays linked.'
          : 'Add someone to this trip. A UPI ID is optional and makes QR payments possible.'
      }
      size="sm"
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="participant-form" className="btn btn-primary" disabled={saving}>
            {saving ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : null}
            {saving ? 'Saving...' : isEdit ? 'Save changes' : 'Add person'}
          </button>
        </div>
      }
    >
      <form id="participant-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800"
          >
            <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p className="leading-5">{error}</p>
          </div>
        ) : null}

        <div>
          <label htmlFor="participant-form-name" className="label">
            Name
          </label>
          <input
            id="participant-form-name"
            className="input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Bhavya"
            maxLength={60}
            autoComplete="off"
            data-autofocus
            required
          />
        </div>

        <div>
          <label htmlFor="participant-form-upi" className="label">
            UPI ID <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input
            id="participant-form-upi"
            className="input"
            value={upiId}
            onChange={(event) => setUpiId(event.target.value)}
            placeholder="name@bank"
            maxLength={100}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck="false"
          />
          <p className="mt-1.5 text-xs leading-5 text-slate-500">
            Used only to build UPI payment links and QR codes. Leave blank to pay by cash or another app.
          </p>
        </div>
      </form>
    </Modal>
  );
}
