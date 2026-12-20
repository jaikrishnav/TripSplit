// components/trip/ExpensesTab.jsx
// Expense history (cards on mobile, table on desktop) with a detail view that
// shows every person's share and the itemized GST breakdown. Edit and delete
// actions live in the detail view; deleting asks for confirmation.

import { useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronRight,
  Pencil,
  Plus,
  Receipt,
  Trash2,
} from 'lucide-react';
import Modal from '../Modal.jsx';
import ConfirmDialog from '../ConfirmDialog.jsx';
import SplitBadge from '../SplitBadge.jsx';
import Avatar from '../Avatar.jsx';
import EmptyState from '../EmptyState.jsx';
import { api } from '../../lib/api.js';
import { formatGstPercent, formatPaise } from '../../lib/money.js';
import { formatDate } from '../../lib/format.js';
import { useToast } from '../../context/ToastContext.jsx';

function namesOf(expense) {
  return expense.shares.map((share) => share.participant_name).join(', ');
}

function ExpenseDetailBody({ expense }) {
  const sharesTotal = expense.shares.reduce((sum, share) => sum + share.share_paise, 0);
  const taxTotal = expense.items.reduce((sum, item) => sum + item.tax_paise, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <SplitBadge type={expense.split_type} />
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <Calendar size={13} aria-hidden="true" />
              {formatDate(expense.expense_date)}
            </span>
          </div>
          <h3 className="mt-2 break-words font-display text-xl font-bold text-navy">
            {expense.description}
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Paid by <span className="font-semibold text-navy">{expense.paid_by_name}</span>
          </p>
        </div>
        <div className="shrink-0 sm:text-right">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Total</p>
          <p className="font-display text-3xl font-extrabold tabular-nums text-navy">
            {formatPaise(expense.amount_paise)}
          </p>
        </div>
      </div>

      {expense.items.length > 0 ? (
        <section aria-labelledby="bill-items-heading">
          <div className="mb-2 flex items-end justify-between gap-3">
            <h4 id="bill-items-heading" className="font-display text-base font-bold text-navy">
              Item breakdown
            </h4>
            <span className="text-xs text-slate-500 tabular-nums">GST {formatPaise(taxTotal)}</span>
          </div>
          <div className="space-y-2.5">
            {expense.items.map((item) => (
              <div key={item.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 break-words font-semibold text-navy">{item.name}</p>
                  <p className="shrink-0 font-semibold tabular-nums text-navy">
                    {formatPaise(item.total_paise)}
                  </p>
                </div>
                <p className="mt-1 text-xs leading-5 text-slate-500 tabular-nums">
                  Base {formatPaise(item.base_paise)} + GST {formatGstPercent(item.gst_bps)} (
                  {formatPaise(item.tax_paise)}) = {formatPaise(item.total_paise)}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {item.assignees.map((assignee) => (
                    <span
                      key={assignee.participant_id}
                      className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200 tabular-nums"
                    >
                      {assignee.participant_name} · {formatPaise(assignee.share_paise)}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between rounded-xl bg-navy px-4 py-3 text-sm text-white">
            <span className="text-indigo-100">Bill total (including GST)</span>
            <span className="font-display text-base font-bold tabular-nums">
              {formatPaise(expense.amount_paise)}
            </span>
          </div>
        </section>
      ) : null}

      <section aria-labelledby="shares-heading">
        <h4 id="shares-heading" className="mb-2 font-display text-base font-bold text-navy">
          Who owes what
        </h4>
        <div className="overflow-hidden rounded-xl border border-slate-200">
          {expense.shares.map((share, index) => (
            <div
              key={share.participant_id}
              className={`flex items-center justify-between gap-3 px-3.5 py-3 ${
                index > 0 ? 'border-t border-slate-100' : ''
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <Avatar name={share.participant_name} size="sm" />
                <span className="truncate text-sm font-medium text-navy">{share.participant_name}</span>
              </div>
              <span className="shrink-0 text-sm font-semibold tabular-nums text-navy">
                {formatPaise(share.share_paise)}
              </span>
            </div>
          ))}
          <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-3.5 py-3 text-sm font-semibold text-navy">
            <span>Total shares</span>
            <span className="tabular-nums">{formatPaise(sharesTotal)}</span>
          </div>
        </div>
        <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 size={14} aria-hidden="true" />
          {sharesTotal === expense.amount_paise
            ? 'Shares add up exactly to the expense total.'
            : 'Shares do not match the expense total.'}
        </p>
      </section>
    </div>
  );
}

export default function ExpensesTab({ expenses, onAddExpense, onEditExpense, onRefresh }) {
  const toast = useToast();
  const [selectedId, setSelectedId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const selectedExpense = expenses.find((expense) => expense.id === selectedId) || null;

  function openDetail(expense) {
    setSelectedId(expense.id);
  }

  function startEdit(expense) {
    setSelectedId(null);
    onEditExpense(expense);
  }

  function askDelete(expense) {
    setSelectedId(null);
    setDeleteTarget(expense);
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteExpense(deleteTarget.trip_id, deleteTarget.id);
      await onRefresh();
      toast.success('Expense deleted. Balances updated.');
      setDeleteTarget(null);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-navy">Expense history</h2>
          <p className="mt-1 text-sm text-slate-500">
            Newest first. Tap any bill to see each person’s share and its GST breakdown.
          </p>
        </div>
        {expenses.length > 0 ? (
          <button type="button" className="btn btn-primary self-start sm:self-auto" onClick={onAddExpense}>
            <Plus size={17} aria-hidden="true" />
            Add expense
          </button>
        ) : null}
      </div>

      {expenses.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No expenses yet"
          description="Add the first bill and TripSplit will work out exactly who owes what."
          action={
            <button type="button" className="btn btn-primary" onClick={onAddExpense}>
              <Plus size={17} aria-hidden="true" />
              Add first expense
            </button>
          }
        />
      ) : (
        <>
          {/* Mobile cards */}
          <div className="space-y-3 md:hidden">
            {expenses.map((expense) => (
              <button
                key={expense.id}
                type="button"
                onClick={() => openDetail(expense)}
                className="card block w-full p-4 text-left transition-all hover:border-brand-200 hover:shadow-lift"
                aria-label={`View details for ${expense.description}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                    <Calendar size={13} aria-hidden="true" />
                    {formatDate(expense.expense_date)}
                  </span>
                  <SplitBadge type={expense.split_type} />
                </div>
                <div className="mt-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words font-semibold text-navy">{expense.description}</p>
                    <p className="mt-1 text-xs text-slate-500">Paid by {expense.paid_by_name}</p>
                  </div>
                  <p className="shrink-0 font-display text-lg font-bold tabular-nums text-navy">
                    {formatPaise(expense.amount_paise)}
                  </p>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <p className="min-w-0 truncate text-xs text-slate-500">{namesOf(expense)}</p>
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-brand-600">
                    Details
                    <ChevronRight size={14} aria-hidden="true" />
                  </span>
                </div>
              </button>
            ))}
          </div>

          {/* Desktop table */}
          <div className="card hidden overflow-hidden md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-400">
                  <th scope="col" className="px-5 py-3 font-semibold">Date</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Expense</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Paid by</th>
                  <th scope="col" className="px-3 py-3 font-semibold">Split</th>
                  <th scope="col" className="px-3 py-3 font-semibold">For</th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expenses.map((expense) => (
                  <tr
                    key={expense.id}
                    className="cursor-pointer transition-colors hover:bg-slate-50/70"
                    onClick={() => openDetail(expense)}
                  >
                    <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-500">
                      {formatDate(expense.expense_date)}
                    </td>
                    <td className="max-w-[220px] px-3 py-3.5">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          openDetail(expense);
                        }}
                        className="max-w-full truncate text-left font-semibold text-navy transition-colors hover:text-brand-700"
                      >
                        {expense.description}
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-slate-600">{expense.paid_by_name}</td>
                    <td className="whitespace-nowrap px-3 py-3.5">
                      <SplitBadge type={expense.split_type} />
                    </td>
                    <td className="max-w-[190px] px-3 py-3.5">
                      <span className="block truncate text-xs text-slate-500" title={namesOf(expense)}>
                        {namesOf(expense)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right">
                      <span className="font-semibold tabular-nums text-navy">
                        {formatPaise(expense.amount_paise)}
                      </span>
                      <ChevronRight
                        size={15}
                        className="ml-2 inline text-slate-300"
                        aria-hidden="true"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Modal
        open={Boolean(selectedExpense)}
        onClose={() => setSelectedId(null)}
        title="Expense details"
        size="lg"
        footer={
          selectedExpense ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                className="btn btn-danger-outline"
                onClick={() => askDelete(selectedExpense)}
              >
                <Trash2 size={16} aria-hidden="true" />
                Delete
              </button>
              <div className="flex flex-1 flex-wrap justify-end gap-2">
                <button type="button" className="btn btn-secondary" onClick={() => setSelectedId(null)}>
                  Close
                </button>
                <button type="button" className="btn btn-primary" onClick={() => startEdit(selectedExpense)}>
                  <Pencil size={16} aria-hidden="true" />
                  Edit expense
                </button>
              </div>
            </div>
          ) : null
        }
      >
        {selectedExpense ? <ExpenseDetailBody expense={selectedExpense} /> : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this expense?"
        message={
          deleteTarget ? (
            <p>
              <span className="font-semibold text-navy">{deleteTarget.description}</span> (
              {formatPaise(deleteTarget.amount_paise)}) will be removed, and every balance will be
              recalculated. This cannot be undone.
            </p>
          ) : null
        }
        confirmLabel="Delete expense"
        loading={deleting}
        onConfirm={handleDelete}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
}
