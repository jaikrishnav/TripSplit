// components/TripSettingsModal.jsx
// Rename a trip, edit its description, or delete the whole trip.

import { useState } from 'react';
import { AlertCircle, Loader2, Trash2 } from 'lucide-react';
import Modal from './Modal.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import { api } from '../lib/api.js';
import { useToast } from '../context/ToastContext.jsx';

export default function TripSettingsModal({ trip, onClose, onSaved, onDeleted }) {
  const toast = useToast();
  const [name, setName] = useState(trip.name);
  const [description, setDescription] = useState(trip.description || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Trip name is required.');
      return;
    }

    setSaving(true);
    try {
      await api.updateTrip(trip.id, {
        name: trimmedName,
        description: description.trim() || null,
      });
      toast.success('Trip details updated.');
      await onSaved();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await api.deleteTrip(trip.id);
      toast.success('Trip deleted.');
      setConfirmDelete(false);
      await onDeleted();
    } catch (requestError) {
      toast.error(requestError.message);
      setConfirmDelete(false);
      setDeleting(false);
    }
  }

  return (
    <>
      <Modal
        open
        onClose={() => {
          if (!saving && !deleting) onClose();
        }}
        title="Trip settings"
        description="Update the trip details or remove the trip permanently."
        size="md"
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="trip-settings-form" className="btn btn-primary" disabled={saving}>
              {saving ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : null}
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        }
      >
        <form id="trip-settings-form" onSubmit={handleSubmit} className="space-y-5" noValidate>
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
            <label htmlFor="settings-trip-name" className="label">
              Trip name
            </label>
            <input
              id="settings-trip-name"
              className="input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={100}
              autoComplete="off"
              data-autofocus
              required
            />
          </div>

          <div>
            <label htmlFor="settings-trip-description" className="label">
              Description <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <textarea
              id="settings-trip-description"
              className="input min-h-[84px] resize-y"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={500}
              rows={3}
              placeholder="A short note about the trip"
            />
          </div>

          <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4">
            <h3 className="font-display text-sm font-bold text-rose-900">Danger zone</h3>
            <p className="mt-1 text-xs leading-5 text-rose-700">
              Deleting this trip permanently removes its people, expenses, itemized bills and recorded
              repayments. This cannot be undone.
            </p>
            <button
              type="button"
              className="btn btn-danger-outline mt-3 bg-white"
              onClick={() => setConfirmDelete(true)}
              disabled={saving || deleting}
            >
              <Trash2 size={16} aria-hidden="true" />
              Delete trip
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this trip?"
        message={
          <p>
            <span className="font-semibold text-navy">{trip.name}</span> and all of its expenses,
            people and repayments will be permanently removed.
          </p>
        }
        confirmLabel="Delete trip"
        loading={deleting}
        onConfirm={handleDelete}
        onClose={() => {
          if (!deleting) setConfirmDelete(false);
        }}
      />
    </>
  );
}
