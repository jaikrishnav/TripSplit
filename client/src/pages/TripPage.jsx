// pages/TripPage.jsx
// Trip workspace with four tabs kept in the URL (?tab=overview|expenses|settle|people).
// All balances, plans, repayments and activity come from the server and are
// refreshed after every mutation.

import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Compass,
  Pencil,
  Plus,
  Receipt,
  Users,
} from 'lucide-react';
import { useTripData } from '../hooks/useTripData.js';
import { useToast } from '../context/ToastContext.jsx';
import { pluralize, timeAgo } from '../lib/format.js';
import Skeleton from '../components/Skeleton.jsx';
import ErrorState from '../components/ErrorState.jsx';
import ActivityFeed from '../components/ActivityFeed.jsx';
import ExpensePanel from '../components/ExpensePanel.jsx';
import TripSettingsModal from '../components/TripSettingsModal.jsx';
import OverviewTab from '../components/trip/OverviewTab.jsx';
import ExpensesTab from '../components/trip/ExpensesTab.jsx';
import SettleTab from '../components/trip/SettleTab.jsx';
import PeopleTab from '../components/trip/PeopleTab.jsx';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'expenses', label: 'Expenses' },
  { id: 'settle', label: 'Settle up' },
  { id: 'people', label: 'People' },
];

function TripSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading trip">
      <div className="space-y-3">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-9 w-2/3 max-w-md" />
        <Skeleton className="h-4 w-full max-w-xl" />
        <div className="flex gap-4">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-32" />
        </div>
      </div>
      <div className="flex gap-4 border-b border-slate-200 pb-3">
        <Skeleton className="h-5 w-20" />
        <Skeleton className="h-5 w-20" />
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-5 w-16" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className="card space-y-3 p-5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-3 w-28" />
          </div>
        ))}
      </div>
      <div className="card space-y-4 p-5">
        <Skeleton className="h-5 w-40" />
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Skeleton className="h-9 w-9 rounded-full" />
              <Skeleton className="h-4 w-28" />
            </div>
            <Skeleton className="h-4 w-20" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function TripPage() {
  const { tripId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const tabParam = searchParams.get('tab');
  const activeTab = TABS.some((tab) => tab.id === tabParam) ? tabParam : 'overview';

  const [expensePanel, setExpensePanel] = useState(null); // { expense: object | null }
  const [settingsOpen, setSettingsOpen] = useState(false);

  const { data, loading, error, reload, refresh } = useTripData(tripId);

  function setTab(tab) {
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (tab === 'overview') next.delete('tab');
        else next.set('tab', tab);
        return next;
      },
      { replace: true },
    );
  }

  function handleAddExpense() {
    if (!data) return;
    if (data.participants.length === 0) {
      toast.info('Add at least one person before adding an expense.');
      setTab('people');
      return;
    }
    setExpensePanel({ expense: null });
  }

  function handleEditExpense(expense) {
    setExpensePanel({ expense });
  }

  async function handleExpenseSaved(mode) {
    await refresh();
    setExpensePanel(null);
    setTab('expenses');
    toast.success(
      mode === 'edit'
        ? 'Expense updated. Balances recalculated.'
        : 'Expense added. Balances updated.',
    );
  }

  function handleTabKeyDown(event, tabId) {
    const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();

    const currentIndex = TABS.findIndex((tab) => tab.id === tabId);
    let nextIndex = currentIndex;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % TABS.length;
    if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + TABS.length) % TABS.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = TABS.length - 1;

    const nextTab = TABS[nextIndex];
    setTab(nextTab.id);
    document.getElementById(`tab-${nextTab.id}`)?.focus();
  }

  if (loading && !data) {
    return <TripSkeleton />;
  }

  if (error && !data) {
    if (error.status === 404) {
      return (
        <div className="card mx-auto max-w-lg px-6 py-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-600">
            <Compass size={26} aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-extrabold text-navy">Trip not found</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            This trip may have been deleted, or the link is not correct.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
            <Link to="/app" className="btn btn-primary">
              <ArrowLeft size={16} aria-hidden="true" />
              Back to dashboard
            </Link>
            <Link to="/" className="btn btn-secondary">
              Home
            </Link>
          </div>
        </div>
      );
    }

    return (
      <div>
        <Link
          to="/app"
          className="mb-4 inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-navy"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Dashboard
        </Link>
        <ErrorState
          title="Could not load this trip"
          message={error.message}
          onRetry={reload}
        />
      </div>
    );
  }

  if (!data) return null;

  const { trip, participants, expenses, balances, plan, settlements, activities } = data;

  return (
    <div>
      {/* Header */}
      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <Link
            to="/app"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg text-sm font-medium text-slate-500 transition-colors hover:text-navy"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Dashboard
          </Link>
          <h1 className="mt-1 break-words font-display text-2xl font-extrabold tracking-tight text-navy sm:text-3xl">
            {trip.name}
          </h1>
          {trip.description ? (
            <p className="mt-2 max-w-2xl break-words text-sm leading-6 text-slate-600">
              {trip.description}
            </p>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 sm:text-sm">
            <span className="inline-flex items-center gap-1.5">
              <Users size={14} aria-hidden="true" />
              {pluralize(participants.length, 'person', 'people')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Receipt size={14} aria-hidden="true" />
              {pluralize(expenses.length, 'expense')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Calendar size={14} aria-hidden="true" />
              Created {timeAgo(trip.created_at)}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2 min-[440px]:flex-row sm:shrink-0">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setSettingsOpen(true)}
          >
            <Pencil size={16} aria-hidden="true" />
            Trip settings
          </button>
          <button type="button" className="btn btn-primary" onClick={handleAddExpense}>
            <Plus size={17} aria-hidden="true" />
            Add expense
          </button>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
        >
          <span>Some data could not refresh: {error.message}</span>
          <button type="button" className="btn btn-secondary min-h-[40px] px-3" onClick={refresh}>
            Retry
          </button>
        </div>
      ) : null}

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Trip sections"
        className="mb-5 flex gap-0.5 overflow-x-auto border-b border-slate-200 sm:gap-1"
      >
        {TABS.map((tab) => {
          const selected = activeTab === tab.id;
          let count = null;
          if (tab.id === 'expenses') count = expenses.length;
          if (tab.id === 'people') count = participants.length;

          return (
            <button
              key={tab.id}
              id={`tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setTab(tab.id)}
              onKeyDown={(event) => handleTabKeyDown(event, tab.id)}
              className={`inline-flex min-h-[44px] items-center gap-1 whitespace-nowrap border-b-2 px-2 text-xs font-semibold transition-colors focus-visible:ring-inset focus-visible:ring-offset-0 sm:gap-1.5 sm:px-3.5 sm:text-sm ${
                selected
                  ? 'border-brand-600 text-brand-700'
                  : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-navy'
              }`}
            >
              {tab.label}
              {count !== null ? (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums sm:text-[11px] ${
                    tab.id === 'people' ? 'hidden sm:inline' : ''
                  } ${selected ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-500'}`}
                >
                  {count}
                </span>
              ) : null}
              {tab.id === 'settle' && !plan.allSettled ? (
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Active tab */}
      <div
        key={activeTab}
        id={`panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`tab-${activeTab}`}
        className="animate-fade-in"
      >
        {activeTab === 'overview' ? (
          <div className="space-y-5">
            <OverviewTab
              participants={participants}
              expenses={expenses}
              balances={balances}
              plan={plan}
              onAddExpense={handleAddExpense}
              onGoToTab={setTab}
            />
            {expenses.length > 0 ? (
              <section className="card p-5" aria-labelledby="trip-activity-heading">
                <div className="mb-2">
                  <h2 id="trip-activity-heading" className="font-display text-lg font-bold text-navy">
                    Trip activity
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Recent expenses and repayments in this trip.
                  </p>
                </div>
                <ActivityFeed
                  activities={activities.slice(0, 5)}
                  emptyText="Add an expense to see activity here."
                />
              </section>
            ) : null}
          </div>
        ) : null}

        {activeTab === 'expenses' ? (
          <ExpensesTab
            expenses={expenses}
            onAddExpense={handleAddExpense}
            onEditExpense={handleEditExpense}
            onRefresh={refresh}
          />
        ) : null}

        {activeTab === 'settle' ? (
          <SettleTab
            trip={trip}
            balances={balances}
            plan={plan}
            settlements={settlements}
            expenses={expenses}
            onRefresh={refresh}
            onAddExpense={handleAddExpense}
          />
        ) : null}

        {activeTab === 'people' ? (
          <PeopleTab
            trip={trip}
            participants={participants}
            expenses={expenses}
            settlements={settlements}
            onRefresh={refresh}
          />
        ) : null}
      </div>

      {expensePanel ? (
        <ExpensePanel
          key={expensePanel.expense?.id || 'new-expense'}
          expense={expensePanel.expense}
          trip={trip}
          participants={participants}
          onClose={() => setExpensePanel(null)}
          onSaved={handleExpenseSaved}
        />
      ) : null}

      {settingsOpen ? (
        <TripSettingsModal
          trip={trip}
          onClose={() => setSettingsOpen(false)}
          onSaved={async () => {
            await refresh();
            setSettingsOpen(false);
          }}
          onDeleted={async () => {
            navigate('/app', { replace: true });
          }}
        />
      ) : null}
    </div>
  );
}
