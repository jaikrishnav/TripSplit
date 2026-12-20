// components/ExpensePanel.jsx
// Add or edit an expense. Full-screen sheet on mobile, side panel on desktop.
// Three split modes: Equal (everyone, locked), Subset (chips), Itemized
// (items with GST and assignees). Per-person preview comes from the server's
// preview endpoint, which calls the same share functions as a real write.

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Info,
  Loader2,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
import Modal from './Modal.jsx';
import Avatar from './Avatar.jsx';
import Skeleton from './Skeleton.jsx';
import { api } from '../lib/api.js';
import { todayIso } from '../lib/format.js';
import {
  GST_PRESETS,
  bpsToPercentInput,
  computeGstPaiseForDisplay,
  formatGstPercent,
  formatPaise,
  paiseToRupeeInput,
  parsePercentToBps,
  parseRupeesToPaise,
} from '../lib/money.js';

let nextItemKey = 1;

const SPLIT_MODES = [
  { id: 'equal', label: 'Equal' },
  { id: 'subset', label: 'Subset' },
  { id: 'itemized', label: 'Itemized' },
];

const MODE_HELP = {
  equal: 'Split evenly between everyone in the trip. All people are included.',
  subset: 'Pick only the people who share this expense. The payer can be left out.',
  itemized: 'Add each item, choose its GST rate, and assign who shared it.',
};

const GST_OPTIONS = [
  ...GST_PRESETS.map((percent) => ({ value: String(percent), label: `${percent}%` })),
  { value: 'custom', label: 'Custom' },
];

function makeItemRow(assigneeIds) {
  const key = nextItemKey;
  nextItemKey += 1;
  return { key, name: '', baseInput: '', gstMode: '0', customGst: '', assigneeIds: [...assigneeIds] };
}

function gstModeFromBps(bps) {
  const preset = GST_PRESETS.find((percent) => percent * 100 === bps);
  return preset === undefined ? 'custom' : String(preset);
}

function buildInitialForm(expense, participants) {
  const allIds = participants.map((person) => person.id);

  if (!expense) {
    return {
      description: '',
      amountInput: '',
      expenseDate: todayIso(),
      paidBy: allIds[0] || '',
      splitType: 'equal',
      // Subset starts with everyone selected; users can clear or toggle.
      subsetIds: [...allIds],
      itemRows: [makeItemRow(allIds)],
    };
  }

  const rows =
    expense.items.length > 0
      ? expense.items.map((item) => ({
          key: (() => {
            const key = nextItemKey;
            nextItemKey += 1;
            return key;
          })(),
          name: item.name,
          baseInput: paiseToRupeeInput(item.base_paise),
          gstMode: gstModeFromBps(item.gst_bps),
          customGst: bpsToPercentInput(item.gst_bps),
          assigneeIds: item.assignees.map((assignee) => assignee.participant_id),
        }))
      : [makeItemRow(allIds)];

  return {
    description: expense.description,
    amountInput:
      expense.split_type === 'itemized' ? '' : paiseToRupeeInput(expense.amount_paise),
    expenseDate: expense.expense_date || todayIso(),
    paidBy: expense.paid_by || allIds[0] || '',
    splitType: expense.split_type,
    // Zero shares are stored too, so this restores the exact chosen group.
    subsetIds: expense.shares.map((share) => share.participant_id),
    itemRows: rows,
  };
}

function parseMoneyInput(text) {
  if (text.trim() === '') return { paise: null, error: '' };
  try {
    return { paise: parseRupeesToPaise(text), error: '' };
  } catch (error) {
    return { paise: null, error: error.message };
  }
}

function parseGstInput(row) {
  if (row.gstMode !== 'custom') {
    return { bps: Number(row.gstMode) * 100, error: '' };
  }
  if (row.customGst.trim() === '') return { bps: null, error: 'Enter a GST rate.' };
  try {
    return { bps: parsePercentToBps(row.customGst), error: '' };
  } catch (error) {
    return { bps: null, error: error.message };
  }
}

function chipClass(selected) {
  return `inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
    selected
      ? 'bg-brand-600 text-white hover:bg-brand-700'
      : 'border border-slate-200 bg-white text-slate-600 hover:border-brand-200 hover:text-brand-700'
  }`;
}

export default function ExpensePanel({ expense, trip, participants, onClose, onSaved }) {
  const isEdit = Boolean(expense);
  const allIds = useMemo(() => participants.map((person) => person.id), [participants]);

  const [form, setForm] = useState(() => buildInitialForm(expense, participants));
  const { description, amountInput, expenseDate, paidBy, splitType, subsetIds, itemRows } = form;

  const [preview, setPreview] = useState(null);
  const [previewStatus, setPreviewStatus] = useState('idle'); // idle | loading | ready | error
  const [previewError, setPreviewError] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const errorRef = useRef(null);

  useEffect(() => {
    if (formError) errorRef.current?.scrollIntoView({ block: 'nearest' });
  }, [formError]);

  function updateForm(patch) {
    setForm((previous) => ({ ...previous, ...patch }));
  }

  function updateItem(key, patch) {
    setForm((previous) => ({
      ...previous,
      itemRows: previous.itemRows.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    }));
  }

  function addItem() {
    setForm((previous) => ({ ...previous, itemRows: [...previous.itemRows, makeItemRow(allIds)] }));
  }

  function removeItem(key) {
    setForm((previous) => ({
      ...previous,
      itemRows: previous.itemRows.filter((row) => row.key !== key),
    }));
  }

  function toggleSubset(id) {
    setForm((previous) => ({
      ...previous,
      subsetIds: previous.subsetIds.includes(id)
        ? previous.subsetIds.filter((personId) => personId !== id)
        : [...previous.subsetIds, id],
    }));
  }

  function toggleAssignee(key, id) {
    setForm((previous) => ({
      ...previous,
      itemRows: previous.itemRows.map((row) => {
        if (row.key !== key) return row;
        const hasPerson = row.assigneeIds.includes(id);
        return {
          ...row,
          assigneeIds: hasPerson
            ? row.assigneeIds.filter((personId) => personId !== id)
            : [...row.assigneeIds, id],
        };
      }),
    }));
  }

  function setAllAssignees(key) {
    setForm((previous) => ({
      ...previous,
      itemRows: previous.itemRows.map((row) =>
        row.key === key ? { ...row, assigneeIds: [...allIds] } : row,
      ),
    }));
  }

  function clearAssignees(key) {
    setForm((previous) => ({
      ...previous,
      itemRows: previous.itemRows.map((row) =>
        row.key === key ? { ...row, assigneeIds: [] } : row,
      ),
    }));
  }

  function handleGstModeChange(row, value) {
    if (value === 'custom') {
      const fallback =
        row.customGst || (row.gstMode !== 'custom' ? bpsToPercentInput(Number(row.gstMode) * 100) : '');
      updateItem(row.key, { gstMode: 'custom', customGst: fallback });
    } else {
      updateItem(row.key, { gstMode: value });
    }
  }

  // ---- Derived display values ---------------------------------------------
  const amountParsed = parseMoneyInput(amountInput);

  const itemViews = itemRows.map((row, index) => {
    const base = parseMoneyInput(row.baseInput);
    const gst = parseGstInput(row);
    const canTotal = base.paise !== null && gst.bps !== null;
    const taxPaise = canTotal ? computeGstPaiseForDisplay(base.paise, gst.bps) : null;
    const totalPaise = canTotal ? base.paise + taxPaise : null;
    return {
      row,
      index,
      basePaise: base.paise,
      baseError: base.error,
      gstBps: gst.bps,
      gstError: gst.error,
      taxPaise,
      totalPaise,
    };
  });

  const clientGrandTotalPaise =
    splitType === 'itemized' && itemViews.length > 0 && itemViews.every((view) => view.totalPaise !== null)
      ? itemViews.reduce((sum, view) => sum + view.totalPaise, 0)
      : null;

  const clientTaxTotalPaise =
    itemViews.length > 0 && itemViews.every((view) => view.taxPaise !== null)
      ? itemViews.reduce((sum, view) => sum + view.taxPaise, 0)
      : null;

  /**
   * Build the exact body the preview endpoint needs. The error message explains
   * what is missing when the body is not ready yet.
   */
  function buildShareRequest() {
    if (splitType === 'equal' || splitType === 'subset') {
      if (amountParsed.paise === null) {
        return { error: amountParsed.error || 'Enter an amount to see each person’s share.' };
      }
      if (splitType === 'equal') {
        if (allIds.length === 0) return { error: 'Add at least one person before adding an expense.' };
        return {
          body: { split_type: 'equal', amount_paise: amountParsed.paise, participant_ids: allIds },
        };
      }
      if (subsetIds.length === 0) {
        return { error: 'Choose at least one person to share this expense.' };
      }
      return {
        body: { split_type: 'subset', amount_paise: amountParsed.paise, participant_ids: subsetIds },
      };
    }

    // Itemized
    if (itemViews.length === 0) {
      return { error: 'Add at least one item to build the bill.' };
    }

    const items = [];
    for (const view of itemViews) {
      const { row, index } = view;
      const prefix = `Item ${index + 1}: `;
      if (row.name.trim() === '') return { error: `${prefix}enter an item name.` };
      if (row.baseInput.trim() === '') return { error: `${prefix}enter a base price.` };
      if (view.baseError) return { error: `${prefix}${view.baseError}` };
      if (view.gstBps === null) return { error: `${prefix}${view.gstError}` };
      if (row.assigneeIds.length === 0) {
        return { error: `${prefix}choose at least one person to share it.` };
      }
      items.push({
        name: row.name.trim(),
        base_paise: view.basePaise,
        gst_bps: view.gstBps,
        assignee_ids: row.assigneeIds,
      });
    }
    return { body: { split_type: 'itemized', items } };
  }

  const shareRequest = buildShareRequest();
  const previewKey = shareRequest.body ? JSON.stringify(shareRequest.body) : 'invalid';

  // Live preview: debounce briefly, abort stale requests, and clear old shares
  // immediately so the visible preview can never be stale or disagree.
  useEffect(() => {
    if (previewKey === 'invalid') {
      setPreview(null);
      setPreviewStatus('idle');
      setPreviewError('');
      return undefined;
    }

    const controller = new AbortController();
    setPreview(null);
    setPreviewStatus('loading');
    setPreviewError('');

    const timer = window.setTimeout(async () => {
      try {
        const result = await api.previewExpense(trip.id, JSON.parse(previewKey), {
          signal: controller.signal,
        });
        setPreview(result);
        setPreviewStatus('ready');
      } catch (error) {
        if (error?.name === 'AbortError') return;
        setPreview(null);
        setPreviewError(error.message);
        setPreviewStatus('error');
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [previewKey, trip.id]);

  const previewSharesById = new Map(
    (preview?.shares || []).map((share) => [share.participant_id, share.share_paise]),
  );

  const displayGrandTotalPaise =
    splitType === 'itemized'
      ? preview
        ? preview.amount_paise
        : previewStatus === 'loading'
          ? clientGrandTotalPaise
          : null
      : null;

  function handleClose() {
    if (!saving) onClose();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError('');

    if (!description.trim()) {
      setFormError('Add a short description for this expense.');
      return;
    }
    if (!paidBy) {
      setFormError('Choose who paid.');
      return;
    }
    if (!expenseDate) {
      setFormError('Choose a date.');
      return;
    }

    const request = buildShareRequest();
    if (!request.body) {
      setFormError(request.error || 'Check the expense details above.');
      return;
    }

    const payload = {
      description: description.trim(),
      paid_by: paidBy,
      expense_date: expenseDate,
      ...request.body,
    };

    setSaving(true);
    try {
      if (isEdit) {
        await api.updateExpense(trip.id, expense.id, payload);
      } else {
        await api.createExpense(trip.id, payload);
      }
      await onSaved(isEdit ? 'edit' : 'create');
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={handleClose}
      variant="side"
      title={isEdit ? 'Edit expense' : 'Add an expense'}
      description="Equal, subset, or an itemized bill with GST. Shares preview live as you type."
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn btn-secondary" onClick={handleClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="expense-form" className="btn btn-primary" disabled={saving}>
            {saving ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : null}
            {saving ? 'Saving...' : isEdit ? 'Save changes' : 'Add expense'}
          </button>
        </div>
      }
    >
      <form id="expense-form" onSubmit={handleSubmit} className="space-y-6" noValidate>
        {formError ? (
          <div
            ref={errorRef}
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800"
          >
            <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p className="leading-5">{formError}</p>
          </div>
        ) : null}

        {/* Basics */}
        <section className="space-y-4">
          <div>
            <label htmlFor="expense-description" className="label">
              Description
            </label>
            <input
              id="expense-description"
              className="input"
              value={description}
              onChange={(event) => updateForm({ description: event.target.value })}
              placeholder="e.g. Roadside Momos"
              maxLength={200}
              autoComplete="off"
              data-autofocus
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {splitType !== 'itemized' ? (
              <div>
                <label htmlFor="expense-amount" className="label">
                  Amount (rupees)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center font-display text-base font-bold text-slate-400">
                    ₹
                  </span>
                  <input
                    id="expense-amount"
                    className="input pl-8 font-display text-lg font-bold tabular-nums"
                    value={amountInput}
                    onChange={(event) => updateForm({ amountInput: event.target.value })}
                    placeholder="0"
                    inputMode="decimal"
                    autoComplete="off"
                    aria-invalid={Boolean(amountParsed.error)}
                    required
                  />
                </div>
                {amountParsed.error ? (
                  <p className="mt-1.5 text-xs text-rose-600">{amountParsed.error}</p>
                ) : (
                  <p className="mt-1.5 text-xs text-slate-500">
                    Rupees, up to 2 decimals, for example 400 or 129.50.
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs leading-5 text-slate-500">
                <span className="font-semibold text-slate-700">Itemized bill.</span> The total comes from
                the items below, including GST.
              </div>
            )}

            <div>
              <label htmlFor="expense-date" className="label">
                Date
              </label>
              <input
                id="expense-date"
                type="date"
                className="input"
                value={expenseDate}
                onChange={(event) => updateForm({ expenseDate: event.target.value })}
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="expense-payer" className="label">
              Paid by
            </label>
            <select
              id="expense-payer"
              className="input"
              value={paidBy}
              onChange={(event) => updateForm({ paidBy: event.target.value })}
            >
              {participants.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
            {splitType === 'subset' ? (
              <p className="mt-1.5 text-xs text-slate-500">The payer does not need to be in the subset.</p>
            ) : null}
            {splitType === 'itemized' ? (
              <p className="mt-1.5 text-xs text-slate-500">
                The payer does not need to be assigned to any item.
              </p>
            ) : null}
          </div>

          <div>
            <span className="label">Split mode</span>
            <div
              role="group"
              aria-label="Split mode"
              className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1"
            >
              {SPLIT_MODES.map((mode) => {
                const active = splitType === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateForm({ splitType: mode.id })}
                    className={`min-h-[44px] rounded-lg px-2 text-sm font-semibold transition-colors ${
                      active
                        ? 'bg-white text-navy shadow-sm'
                        : 'text-slate-500 hover:text-navy'
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-500">{MODE_HELP[splitType]}</p>
          </div>

          {splitType === 'equal' ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
              <p className="text-xs font-medium text-slate-500">
                Equal split includes all {participants.length}{' '}
                {participants.length === 1 ? 'person' : 'people'} and is locked to everyone.
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {participants.map((person) => (
                  <span
                    key={person.id}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <Check size={13} aria-hidden="true" />
                    {person.name}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {splitType === 'subset' ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500">Choose who shares this expense.</p>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    className="min-h-[44px] rounded-lg px-3 text-xs font-semibold text-brand-700 hover:bg-brand-50"
                    onClick={() => updateForm({ subsetIds: [...allIds] })}
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    className="min-h-[44px] rounded-lg px-3 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-navy"
                    onClick={() => updateForm({ subsetIds: [] })}
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {participants.map((person) => {
                  const selected = subsetIds.includes(person.id);
                  return (
                    <button
                      key={person.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleSubset(person.id)}
                      className={chipClass(selected)}
                    >
                      {selected ? <Check size={13} aria-hidden="true" /> : null}
                      {person.name}
                    </button>
                  );
                })}
              </div>
              {subsetIds.length === 0 ? (
                <p className="mt-2 text-xs text-amber-700">Choose at least one person for this subset.</p>
              ) : null}
            </div>
          ) : null}
        </section>

        {/* Itemized bill editor */}
        {splitType === 'itemized' ? (
          <section className="space-y-3" aria-labelledby="bill-items-editor-heading">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 id="bill-items-editor-heading" className="font-display text-base font-bold text-navy">
                  Bill items
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  GST is added to each item, then the item total is split among its assignees.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost shrink-0 px-3 text-brand-700 hover:bg-brand-50"
                onClick={addItem}
              >
                <Plus size={16} aria-hidden="true" />
                Add item
              </button>
            </div>

            {itemViews.length === 0 ? (
              <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-300 px-4 py-6 text-center">
                <p className="text-sm text-slate-500">No items yet. Add at least one item to build the bill.</p>
                <button type="button" className="btn btn-secondary mt-3" onClick={addItem}>
                  <Plus size={16} aria-hidden="true" />
                  Add item
                </button>
              </div>
            ) : (
              itemViews.map((view) => {
                const { row, index } = view;
                return (
                  <article key={row.key} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <h4 className="text-sm font-semibold text-navy">Item {index + 1}</h4>
                      <button
                        type="button"
                        className="btn btn-ghost min-h-[40px] px-3 text-xs text-slate-500 hover:bg-rose-50 hover:text-danger-600"
                        onClick={() => removeItem(row.key)}
                        aria-label={`Remove item ${index + 1}`}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                        Remove
                      </button>
                    </div>

                    <div className="space-y-3">
                      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_160px]">
                        <div>
                          <label htmlFor={`item-name-${row.key}`} className="label">
                            Item name
                          </label>
                          <input
                            id={`item-name-${row.key}`}
                            className="input"
                            value={row.name}
                            onChange={(event) => updateItem(row.key, { name: event.target.value })}
                            placeholder="e.g. Thukpa"
                            maxLength={100}
                            autoComplete="off"
                          />
                        </div>
                        <div>
                          <label htmlFor={`item-base-${row.key}`} className="label">
                            Base price (₹)
                          </label>
                          <input
                            id={`item-base-${row.key}`}
                            className="input tabular-nums"
                            value={row.baseInput}
                            onChange={(event) => updateItem(row.key, { baseInput: event.target.value })}
                            placeholder="600"
                            inputMode="decimal"
                            autoComplete="off"
                            aria-invalid={Boolean(view.baseError)}
                          />
                          {row.baseInput.trim() !== '' && view.baseError ? (
                            <p className="mt-1 text-xs text-rose-600">{view.baseError}</p>
                          ) : null}
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label htmlFor={`item-gst-${row.key}`} className="label">
                            GST rate
                          </label>
                          <select
                            id={`item-gst-${row.key}`}
                            className="input"
                            value={row.gstMode}
                            onChange={(event) => handleGstModeChange(row, event.target.value)}
                          >
                            {GST_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        {row.gstMode === 'custom' ? (
                          <div>
                            <label htmlFor={`item-custom-gst-${row.key}`} className="label">
                              Custom GST %
                            </label>
                            <input
                              id={`item-custom-gst-${row.key}`}
                              className="input tabular-nums"
                              value={row.customGst}
                              onChange={(event) => updateItem(row.key, { customGst: event.target.value })}
                              placeholder="e.g. 2.5"
                              inputMode="decimal"
                              maxLength={6}
                              autoComplete="off"
                              aria-invalid={Boolean(row.customGst.trim() !== '' && view.gstError)}
                            />
                            {row.customGst.trim() !== '' && view.gstError ? (
                              <p className="mt-1 text-xs text-rose-600">{view.gstError}</p>
                            ) : (
                              <p className="mt-1 text-xs text-slate-500">0 to 100, up to 2 decimals.</p>
                            )}
                          </div>
                        ) : (
                          <div className="hidden sm:block" aria-hidden="true" />
                        )}
                      </div>

                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="label mb-0">Who shared this item?</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              className="min-h-[44px] rounded-lg px-3 text-xs font-semibold text-brand-700 hover:bg-brand-50"
                              onClick={() => setAllAssignees(row.key)}
                            >
                              <Users size={14} className="mr-1 inline" aria-hidden="true" />
                              Everyone
                            </button>
                            <button
                              type="button"
                              className="min-h-[44px] rounded-lg px-3 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-navy"
                              onClick={() => clearAssignees(row.key)}
                            >
                              Clear
                            </button>
                          </div>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-2">
                          {participants.map((person) => {
                            const selected = row.assigneeIds.includes(person.id);
                            return (
                              <button
                                key={person.id}
                                type="button"
                                aria-pressed={selected}
                                onClick={() => toggleAssignee(row.key, person.id)}
                                className={chipClass(selected)}
                              >
                                {selected ? <Check size={13} aria-hidden="true" /> : null}
                                {person.name}
                              </button>
                            );
                          })}
                        </div>
                        {row.assigneeIds.length === 0 ? (
                          <p className="mt-1.5 text-xs text-amber-700">
                            Choose at least one person for this item.
                          </p>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs ring-1 ring-slate-200">
                        <span className="text-slate-500">
                          {view.gstBps !== null ? `GST at ${formatGstPercent(view.gstBps)}` : 'GST'}
                        </span>
                        {view.totalPaise !== null ? (
                          <span className="font-semibold text-navy tabular-nums">
                            {formatPaise(view.basePaise)} + {formatPaise(view.taxPaise)} GST ={' '}
                            <span className="text-emerald-700">{formatPaise(view.totalPaise)}</span>
                          </span>
                        ) : (
                          <span className="text-slate-400">
                            Enter a base price and GST to see the item total
                          </span>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </section>
        ) : null}

        {/* Live preview */}
        <section
          className="rounded-2xl border border-brand-100 bg-brand-50/50 p-4 sm:p-5"
          aria-labelledby="preview-heading"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 id="preview-heading" className="font-display text-sm font-bold text-navy">
                Live split preview
              </h3>
              <p className="mt-0.5 text-xs leading-5 text-slate-500">
                Per-person shares come from the server’s exact calculation.
              </p>
            </div>
            {previewStatus === 'loading' ? (
              <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-brand-700">
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                Updating...
              </span>
            ) : previewStatus === 'ready' ? (
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-emerald-700">
                <CheckCircle2 size={14} aria-hidden="true" />
                Exact
              </span>
            ) : null}
          </div>

          {splitType === 'itemized' ? (
            <div className="mt-4 flex flex-wrap items-end justify-between gap-3 rounded-xl bg-white px-4 py-3 ring-1 ring-brand-100">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Bill grand total
                </p>
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {clientTaxTotalPaise !== null
                    ? `Includes ${formatPaise(clientTaxTotalPaise)} GST`
                    : 'GST is calculated per item'}
                </p>
              </div>
              <p className="font-display text-2xl font-extrabold tabular-nums text-navy">
                {displayGrandTotalPaise !== null ? formatPaise(displayGrandTotalPaise) : '—'}
              </p>
            </div>
          ) : null}

          {previewStatus === 'ready' && preview ? (
            <div className="mt-4 overflow-hidden rounded-xl bg-white ring-1 ring-brand-100">
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-3.5 py-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Each person’s share
                </p>
                <p className="text-sm font-bold text-navy tabular-nums">{formatPaise(preview.amount_paise)}</p>
              </div>
              <div className="max-h-64 overflow-y-auto p-1.5">
                {participants.map((person) => {
                  const sharePaise = previewSharesById.get(person.id) ?? 0;
                  const included = sharePaise > 0;
                  return (
                    <div
                      key={person.id}
                      className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <Avatar name={person.name} size="sm" />
                        <span
                          className={`truncate text-sm ${
                            included ? 'font-medium text-navy' : 'text-slate-400'
                          }`}
                        >
                          {person.name}
                        </span>
                      </div>
                      <span
                        className={`text-sm font-semibold tabular-nums ${
                          included ? 'text-navy' : 'text-slate-400'
                        }`}
                      >
                        {formatPaise(sharePaise)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : previewStatus === 'loading' ? (
            <div className="mt-4 space-y-3 rounded-xl bg-white p-4 ring-1 ring-brand-100" aria-busy="true">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ) : previewStatus === 'error' ? (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800"
            >
              <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-medium">Could not calculate the preview.</p>
                <p className="mt-0.5 text-xs leading-5">{previewError}</p>
              </div>
            </div>
          ) : (
            <p className="mt-4 flex items-start gap-2 rounded-xl bg-white px-3.5 py-3 text-sm leading-5 text-slate-500 ring-1 ring-brand-100">
              <Info size={16} className="mt-0.5 shrink-0 text-brand-600" aria-hidden="true" />
              {shareRequest.error || 'Complete the details above to see each person’s share.'}
            </p>
          )}
        </section>
      </form>
    </Modal>
  );
}
