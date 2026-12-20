// components/trip/PeopleTab.jsx
// Add, rename, update UPI IDs, or remove people. A person used by an expense
// or repayment cannot be removed; the UI explains why and the server enforces it.

import { useState } from 'react';
import { AlertCircle, Pencil, Plus, Smartphone, Trash2, Users } from 'lucide-react';
import Avatar from '../Avatar.jsx';
import ConfirmDialog from '../ConfirmDialog.jsx';
import EmptyState from '../EmptyState.jsx';
import Modal from '../Modal.jsx';
import ParticipantModal from '../ParticipantModal.jsx';
import { api } from '../../lib/api.js';
import { formatDate } from '../../lib/format.js';
import { useToast } from '../../context/ToastContext.jsx';

function isPersonUsed(personId, expenses, settlements) {
  return (
    expenses.some(
      (expense) =>
        expense.paid_by === personId ||
        expense.shares.some((share) => share.participant_id === personId) ||
        expense.items.some((item) =>
          item.assignees.some((assignee) => assignee.participant_id === personId),
        ),
    ) || settlements.some((item) => item.from_participant === personId || item.to_participant === personId)
  );
}

export default function PeopleTab({ trip, participants, expenses, settlements, onRefresh }) {
  const toast = useToast();
  const [editor, setEditor] = useState(null); // { participant: object | null }
  const [inUseTarget, setInUseTarget] = useState(null);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);

  function askRemove(participant) {
    if (isPersonUsed(participant.id, expenses, settlements)) {
      setInUseTarget(participant);
    } else {
      setRemoveTarget(participant);
    }
  }

  async function handleSaved(participant, mode) {
    await onRefresh();
    setEditor(null);
    toast.success(
      mode === 'edit'
        ? `${participant.name}'s details updated.`
        : `${participant.name} added to the trip.`,
    );
  }

  async function handleRemove() {
    if (!removeTarget) return;
    const target = removeTarget;
    setRemoving(true);
    try {
      await api.deleteParticipant(trip.id, target.id);
      await onRefresh();
      setRemoveTarget(null);
      toast.success(`${target.name} removed from the trip.`);
    } catch (error) {
      setRemoveTarget(null);
      if (error.code === 'PARTICIPANT_IN_USE') {
        setInUseTarget(target);
      } else {
        toast.error(error.message);
      }
    } finally {
      setRemoving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-navy">People</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">
            Everyone sharing this trip. Add a UPI ID to turn suggested transfers into QR codes. People
            used in expenses or repayments can be renamed, but not removed.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary self-start sm:self-auto"
          onClick={() => setEditor({ participant: null })}
        >
          <Plus size={17} aria-hidden="true" />
          Add person
        </button>
      </div>

      {participants.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No travellers yet"
          description="Add the first person to this trip. Names must be unique within a trip."
          action={
            <button type="button" className="btn btn-primary" onClick={() => setEditor({ participant: null })}>
              <Plus size={17} aria-hidden="true" />
              Add first person
            </button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {participants.map((participant) => {
            const used = isPersonUsed(participant.id, expenses, settlements);
            return (
              <article key={participant.id} className="card flex min-w-0 flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={participant.name} size="lg" />
                    <div className="min-w-0">
                      <h3 className="truncate font-display text-base font-bold text-navy">
                        {participant.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Added {formatDate(participant.created_at.slice(0, 10))}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`badge ${
                      used ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {used ? 'In use' : 'Not used yet'}
                  </span>
                </div>

                <div className="mt-4 rounded-xl bg-slate-50 px-3.5 py-3">
                  {participant.upi_id ? (
                    <p className="flex min-w-0 items-center gap-2 text-sm text-slate-700">
                      <Smartphone size={15} className="shrink-0 text-brand-600" aria-hidden="true" />
                      <span className="truncate font-medium" title={participant.upi_id}>
                        {participant.upi_id}
                      </span>
                    </p>
                  ) : (
                    <p className="flex items-center gap-2 text-sm text-slate-500">
                      <Smartphone size={15} className="shrink-0 text-amber-500" aria-hidden="true" />
                      No UPI ID yet. Add one for QR payments.
                    </p>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-secondary flex-1 px-3"
                    onClick={() => setEditor({ participant })}
                  >
                    <Pencil size={15} aria-hidden="true" />
                    Edit details
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost px-3 text-slate-500 hover:bg-rose-50 hover:text-danger-600"
                    onClick={() => askRemove(participant)}
                    aria-label={`Remove ${participant.name}`}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                    Remove
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {editor ? (
        <ParticipantModal
          tripId={trip.id}
          participant={editor.participant}
          onClose={() => setEditor(null)}
          onSaved={handleSaved}
        />
      ) : null}

      <Modal
        open={Boolean(inUseTarget)}
        onClose={() => setInUseTarget(null)}
        title={inUseTarget ? `${inUseTarget.name} cannot be removed` : 'Cannot remove person'}
        size="sm"
        footer={
          <div className="flex justify-end">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setInUseTarget(null)}
              data-autofocus
            >
              Close
            </button>
          </div>
        }
      >
        <div className="flex items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <AlertCircle size={22} aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-2 text-sm leading-6 text-slate-600">
            <p>
              <span className="font-semibold text-navy">{inUseTarget?.name}</span> is part of existing
              expenses or repayments, so removing them would break the trip history.
            </p>
            <p>
              You can rename them or update their UPI ID instead. To remove them, delete their
              expenses and undo the repayments that involve them first.
            </p>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title={removeTarget ? `Remove ${removeTarget.name}?` : 'Remove person?'}
        message={
          removeTarget
            ? `${removeTarget.name} has not been used in any expense or repayment yet. Removing them cannot be undone.`
            : ''
        }
        confirmLabel="Remove person"
        loading={removing}
        onConfirm={handleRemove}
        onClose={() => {
          if (!removing) setRemoveTarget(null);
        }}
      />
    </div>
  );
}
