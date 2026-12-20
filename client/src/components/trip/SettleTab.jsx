// components/trip/SettleTab.jsx
// Settle up: minimum-transfer suggestions, UPI/QR actions, a progress tracker
// for the original plan, repayment history with undo, and an all-settled state.

import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  QrCode,
  Receipt,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import Avatar from '../Avatar.jsx';
import ConfirmDialog from '../ConfirmDialog.jsx';
import EmptyState from '../EmptyState.jsx';
import RecordPaymentModal from '../RecordPaymentModal.jsx';
import UpiModal from '../UpiModal.jsx';
import { api } from '../../lib/api.js';
import { formatPaise } from '../../lib/money.js';
import { formatDateTime } from '../../lib/format.js';
import { useToast } from '../../context/ToastContext.jsx';

const TRACKER_STYLES = {
  pending: {
    label: 'Pending',
    badge: 'bg-slate-100 text-slate-600',
    bar: 'bg-slate-400',
  },
  partial: {
    label: 'Partially paid',
    badge: 'bg-amber-50 text-amber-700',
    bar: 'bg-amber-500',
  },
  settled: {
    label: 'Settled',
    badge: 'bg-emerald-50 text-emerald-700',
    bar: 'bg-emerald-500',
  },
};

export default function SettleTab({
  trip,
  balances,
  plan,
  settlements,
  expenses,
  onRefresh,
  onAddExpense,
}) {
  const toast = useToast();
  const [paymentTarget, setPaymentTarget] = useState(null);
  const [upiTarget, setUpiTarget] = useState(null);
  const [undoTarget, setUndoTarget] = useState(null);
  const [undoing, setUndoing] = useState(false);

  async function handleRecorded() {
    await onRefresh();
    setPaymentTarget(null);
    toast.success('Repayment recorded. Balances updated.');
  }

  async function handleUndo() {
    if (!undoTarget) return;
    setUndoing(true);
    try {
      await api.deleteSettlement(trip.id, undoTarget.id);
      await onRefresh();
      setUndoTarget(null);
      toast.success('Repayment undone. Balances updated.');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setUndoing(false);
    }
  }

  if (expenses.length === 0) {
    return (
      <EmptyState
        icon={Receipt}
        title="Nothing to settle yet"
        description="Once you add expenses, TripSplit will suggest the fewest payments that clear every balance."
        action={
          <button type="button" className="btn btn-primary" onClick={onAddExpense}>
            <Receipt size={17} aria-hidden="true" />
            Add an expense
          </button>
        }
      />
    );
  }

  const allSettled = plan.allSettled;
  const totalRepaid = balances.totalSettledPaise || 0;

  return (
    <div className="space-y-6">
      {allSettled ? (
        <section
          className="card relative overflow-hidden px-5 py-8 text-center sm:px-8 sm:py-10"
          aria-labelledby="all-settled-heading"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full border border-emerald-100"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-14 -left-10 h-40 w-40 rounded-full border border-emerald-100"
          />
          <div className="relative">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 size={34} aria-hidden="true" />
            </div>
            <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
              <Sparkles size={13} aria-hidden="true" />
              All settled
            </span>
            <h2
              id="all-settled-heading"
              className="mt-3 font-display text-2xl font-extrabold tracking-tight text-navy sm:text-3xl"
            >
              Everyone is settled up
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">
              {totalRepaid > 0
                ? `${formatPaise(totalRepaid)} in repayments recorded. Every outstanding balance is now zero.`
                : 'No repayments were needed. Everyone paid exactly their share.'}
            </p>
            <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 tabular-nums">
              Outstanding total {formatPaise(0)}
            </p>
          </div>
        </section>
      ) : (
        <section aria-labelledby="suggested-heading" className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 id="suggested-heading" className="font-display text-xl font-bold text-navy">
                Suggested payments
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-500">
                The fewest transfers that clear every outstanding balance. Pay in any UPI app or mark a
                transfer as paid.
              </p>
            </div>
            <span className="badge self-start bg-amber-50 text-amber-800 tabular-nums sm:self-auto">
              Outstanding {formatPaise(plan.outstandingTotalPaise)}
            </span>
          </div>

          <div className="space-y-3">
            {plan.transfers.map((transfer) => (
              <article key={`${transfer.from.id}-${transfer.to.id}`} className="card p-4 sm:p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={transfer.from.name} size="md" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-navy">{transfer.from.name}</p>
                        <p className="text-[11px] text-slate-500">Pays</p>
                      </div>
                    </div>
                    <ArrowRight size={18} className="shrink-0 text-slate-400" aria-hidden="true" />
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={transfer.to.name} size="md" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-navy">{transfer.to.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {transfer.to.upi_id ? 'UPI ready' : 'No UPI ID yet'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <p className="font-display text-2xl font-extrabold tabular-nums text-navy sm:mr-1">
                      {formatPaise(transfer.amountPaise)}
                    </p>
                    <div className="grid grid-cols-2 gap-2 sm:flex">
                      <button
                        type="button"
                        className="btn btn-primary px-3"
                        onClick={() => setPaymentTarget(transfer)}
                      >
                        <CheckCircle2 size={16} aria-hidden="true" />
                        Mark as paid
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary px-3"
                        onClick={() => setUpiTarget(transfer)}
                      >
                        <QrCode size={16} aria-hidden="true" />
                        UPI / QR
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {plan.tracker.length > 0 ? (
        <section className="card min-w-0 p-5 sm:p-6" aria-labelledby="tracker-heading">
          <h2 id="tracker-heading" className="font-display text-lg font-bold text-navy">
            Settlement tracker
          </h2>
          <p className="mt-1 text-sm leading-6 text-slate-500">
            Progress on the original suggested payments. Part payments update the balances and the
            payment plan right away.
          </p>

          <div className="mt-5 space-y-5">
            {plan.tracker.map((item) => {
              const style = TRACKER_STYLES[item.status] || TRACKER_STYLES.pending;
              // Integer percentage, capped at 100. Display only.
              const percent =
                item.totalPaise > 0
                  ? Math.min(100, Math.floor((item.paidPaise * 100) / item.totalPaise))
                  : 0;
              return (
                <div key={`${item.from.id}-${item.to.id}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2 text-sm">
                      <span className="truncate font-semibold text-navy">{item.from.name}</span>
                      <ArrowRight size={14} className="shrink-0 text-slate-400" aria-hidden="true" />
                      <span className="truncate font-semibold text-navy">{item.to.name}</span>
                    </div>
                    <span className={`badge ${style.badge}`}>{style.label}</span>
                  </div>

                  <div
                    className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100"
                    role="progressbar"
                    aria-label={`Progress for ${item.from.name} paying ${item.to.name}`}
                    aria-valuemin={0}
                    aria-valuemax={item.totalPaise}
                    aria-valuenow={item.paidPaise}
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${style.bar}`}
                      style={{ width: `${percent}%` }}
                    />
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
                    <span>
                      Paid {formatPaise(item.paidPaise)} of {formatPaise(item.totalPaise)}
                    </span>
                    <span>
                      {item.remainingPaise > 0
                        ? `${formatPaise(item.remainingPaise)} remaining`
                        : 'Fully settled'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      <section aria-labelledby="history-heading">
        <div className="mb-3">
          <h2 id="history-heading" className="font-display text-lg font-bold text-navy">
            Repayment history
          </h2>
          <p className="mt-1 text-sm leading-6 text-slate-500">
            Every recorded payment. Undo removes it and restores the outstanding balance.
          </p>
        </div>

        {settlements.length === 0 ? (
          <div className="card px-5 py-6 text-center text-sm text-slate-500">
            No repayments recorded yet. When you mark a transfer as paid, it will appear here.
          </div>
        ) : (
          <div className="card overflow-hidden">
            <ul className="divide-y divide-slate-100">
              {settlements.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="flex min-w-0 items-start gap-3 sm:items-center">
                    <div className="flex shrink-0 -space-x-2">
                      <Avatar name={item.from_name} size="sm" className="ring-2 ring-white" />
                      <Avatar name={item.to_name} size="sm" className="ring-2 ring-white" />
                    </div>
                    <div className="min-w-0">
                      <p className="break-words text-sm text-slate-600">
                        <span className="font-semibold text-navy">{item.from_name}</span> paid{' '}
                        <span className="font-semibold text-navy">{item.to_name}</span>
                      </p>
                      <p className="mt-0.5 break-words text-xs leading-5 text-slate-400">
                        {formatDateTime(item.paid_at)}
                        {item.note ? ` · ${item.note}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center justify-between gap-3 sm:justify-end">
                    <p className="text-sm font-semibold tabular-nums text-navy">
                      {formatPaise(item.amount_paise)}
                    </p>
                    <button
                      type="button"
                      className="btn btn-ghost min-h-[40px] px-3 text-xs text-slate-500 hover:bg-rose-50 hover:text-danger-600"
                      onClick={() => setUndoTarget(item)}
                      aria-label={`Undo repayment of ${formatPaise(item.amount_paise)} from ${item.from_name} to ${item.to_name}`}
                    >
                      <RotateCcw size={14} aria-hidden="true" />
                      Undo
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {paymentTarget ? (
        <RecordPaymentModal
          target={paymentTarget}
          tripId={trip.id}
          onClose={() => setPaymentTarget(null)}
          onRecorded={handleRecorded}
        />
      ) : null}

      {upiTarget ? (
        <UpiModal
          target={upiTarget}
          tripId={trip.id}
          onClose={() => setUpiTarget(null)}
          onParticipantUpdated={onRefresh}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(undoTarget)}
        title="Undo this repayment?"
        message={
          undoTarget
            ? `${undoTarget.from_name} → ${undoTarget.to_name}, ${formatPaise(undoTarget.amount_paise)}, recorded ${formatDateTime(undoTarget.paid_at)}. Undoing it adds the amount back to outstanding balances.`
            : ''
        }
        confirmLabel="Undo repayment"
        loading={undoing}
        onConfirm={handleUndo}
        onClose={() => {
          if (!undoing) setUndoTarget(null);
        }}
      />
    </div>
  );
}
