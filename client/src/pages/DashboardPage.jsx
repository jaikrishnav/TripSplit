// pages/DashboardPage.jsx
// Lists every trip with totals, runs the official Arunachal demo, and shows
// a combined recent activity feed. Supports deep links:
//   /app?new=1  -> opens the create-trip dialog
//   /app?demo=1 -> loads the official demo trip once

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ChevronRight,
  IndianRupee,
  Loader2,
  Plus,
  Receipt,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { formatPaise } from '../lib/money.js';
import { pluralize, timeAgo } from '../lib/format.js';
import { useApiResource } from '../hooks/useApiResource.js';
import { useToast } from '../context/ToastContext.jsx';
import ActivityFeed from '../components/ActivityFeed.jsx';
import CreateTripModal from '../components/CreateTripModal.jsx';
import EmptyState from '../components/EmptyState.jsx';
import ErrorState from '../components/ErrorState.jsx';
import Skeleton from '../components/Skeleton.jsx';

function StatCard({ icon: Icon, label, value, hint, tone = 'brand' }) {
  const tile =
    tone === 'emerald'
      ? 'bg-emerald-50 text-emerald-600'
      : tone === 'amber'
        ? 'bg-amber-50 text-amber-600'
        : 'bg-brand-50 text-brand-600';
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tile}`}>
          <Icon size={18} aria-hidden="true" />
        </span>
      </div>
      <p className="mt-3 font-display text-2xl font-extrabold tracking-tight text-navy tabular-nums sm:text-3xl">
        {value}
      </p>
      <p className="mt-1 text-xs text-slate-500">{hint}</p>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className="card p-5">
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-9 w-9 rounded-xl" />
            </div>
            <Skeleton className="mt-4 h-8 w-28" />
            <Skeleton className="mt-2 h-3 w-32" />
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="card space-y-4 p-5">
              <div className="flex items-center gap-3">
                <Skeleton className="h-11 w-11 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-4/5" />
              <div className="flex justify-between border-t border-slate-100 pt-4">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-5 w-20" />
              </div>
            </div>
          ))}
        </div>
        <div className="card space-y-4 p-5">
          <Skeleton className="h-4 w-32" />
          {[0, 1, 2, 3, 4].map((item) => (
            <div key={item} className="flex items-center gap-3">
              <Skeleton className="h-9 w-9 rounded-full" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const wantsNew = searchParams.get('new') === '1';
  const wantsDemo = searchParams.get('demo') === '1';

  const [showCreate, setShowCreate] = useState(wantsNew);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const demoStartedRef = useRef(false);

  const resource = useApiResource(async () => {
    const { trips } = await api.listTrips();
    // Combine per-trip activity into one dashboard feed, newest first.
    const perTrip = await Promise.all(
      trips.map(async (trip) => {
        const { activities } = await api.getActivity(trip.id);
        return activities;
      }),
    );
    const activities = perTrip
      .flat()
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 7);
    return { trips, activities };
  }, []);

  const clearParam = useCallback(
    (key) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.delete(key);
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  useEffect(() => {
    if (wantsNew) setShowCreate(true);
  }, [wantsNew]);

  const closeCreate = useCallback(() => {
    setShowCreate(false);
    if (wantsNew) clearParam('new');
  }, [wantsNew, clearParam]);

  const loadDemo = useCallback(async () => {
    if (loadingDemo) return;
    setLoadingDemo(true);
    try {
      const result = await api.loadDemo();
      toast.success('Arunachal demo trip loaded.');
      navigate(`/trips/${result.trip.id}`);
    } catch (error) {
      toast.error(error.message);
      if (wantsDemo) clearParam('demo');
    } finally {
      setLoadingDemo(false);
    }
  }, [loadingDemo, navigate, toast, wantsDemo, clearParam]);

  useEffect(() => {
    if (wantsDemo && !demoStartedRef.current) {
      demoStartedRef.current = true;
      loadDemo();
    }
    if (!wantsDemo) demoStartedRef.current = false;
  }, [wantsDemo, loadDemo]);

  async function handleTripCreated(result) {
    setShowCreate(false);
    if (wantsNew) clearParam('new');
    toast.success('Trip created. Add your first expense.');
    navigate(`/trips/${result.trip.id}`);
  }

  const trips = resource.data?.trips ?? [];
  const activities = resource.data?.activities ?? [];
  const totalTrips = trips.length;
  const activeTrips = trips.filter((trip) => trip.expense_count > 0).length;
  const totalSpentPaise = trips.reduce((sum, trip) => sum + trip.total_spent_paise, 0);

  return (
    <div>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">Dashboard</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-navy sm:text-4xl">
            Your trips
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-600">
            Track shared costs and settle up without the spreadsheet.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={loadDemo}
            disabled={loadingDemo}
          >
            {loadingDemo ? (
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles size={16} aria-hidden="true" />
            )}
            {loadingDemo ? 'Loading demo...' : 'Load Arunachal demo trip'}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowCreate(true)}
          >
            <Plus size={17} aria-hidden="true" />
            Create trip
          </button>
        </div>
      </div>

      {resource.loading && !resource.data ? (
        <DashboardSkeleton />
      ) : resource.error && !resource.data ? (
        <ErrorState
          title="Could not load your trips"
          message={resource.error.message}
          onRetry={resource.reload}
        />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              icon={Wallet}
              label="Total trips"
              value={totalTrips}
              hint="Every trip saved in TripSplit"
            />
            <StatCard
              icon={TrendingUp}
              label="Active trips"
              value={activeTrips}
              hint="Trips with at least one expense"
              tone="amber"
            />
            <StatCard
              icon={IndianRupee}
              label="Total expenditure"
              value={formatPaise(totalSpentPaise)}
              hint="Across every trip combined"
              tone="emerald"
            />
          </div>

          {resource.error ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <span>Could not refresh the latest data: {resource.error.message}</span>
              <button type="button" className="btn btn-secondary min-h-[40px] px-3" onClick={resource.refresh}>
                Retry
              </button>
            </div>
          ) : null}

          {trips.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="No trips yet"
              description="Create your first trip, or load the official Arunachal example to see exact splits and the minimum-transfer plan right away."
              action={
                <>
                  <button type="button" className="btn btn-primary" onClick={() => setShowCreate(true)}>
                    <Plus size={17} aria-hidden="true" />
                    Create trip
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={loadDemo}
                    disabled={loadingDemo}
                  >
                    {loadingDemo ? (
                      <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                    ) : (
                      <Sparkles size={16} aria-hidden="true" />
                    )}
                    Load Arunachal demo trip
                  </button>
                </>
              }
            />
          ) : (
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
              <section aria-labelledby="trips-heading" className="min-w-0">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h2 id="trips-heading" className="font-display text-lg font-bold text-navy">
                    All trips <span className="font-sans text-sm font-medium text-slate-400">{totalTrips}</span>
                  </h2>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {trips.map((trip) => (
                    <Link
                      key={trip.id}
                      to={`/trips/${trip.id}`}
                      className="card group flex min-w-0 flex-col p-5 transition-all duration-150 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lift"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                            <Receipt size={20} aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <h3 className="truncate font-display text-base font-bold text-navy">
                              {trip.name}
                            </h3>
                            <p className="mt-0.5 text-xs text-slate-500">
                              Created {timeAgo(trip.created_at)}
                            </p>
                          </div>
                        </div>
                        <ChevronRight
                          size={18}
                          className="mt-1 shrink-0 text-slate-300 transition-colors group-hover:text-brand-600"
                          aria-hidden="true"
                        />
                      </div>

                      {trip.description ? (
                        <p className="mt-3 line-clamp-2 text-sm leading-6 text-slate-600">
                          {trip.description}
                        </p>
                      ) : (
                        <p className="mt-3 text-sm italic text-slate-400">No description</p>
                      )}

                      <div className="mt-5 flex items-end justify-between gap-3 border-t border-slate-100 pt-4">
                        <div className="flex min-w-0 flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1.5">
                            <Users size={14} aria-hidden="true" />
                            {pluralize(trip.participant_count, 'person', 'people')}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <Receipt size={14} aria-hidden="true" />
                            {pluralize(trip.expense_count, 'expense')}
                          </span>
                        </div>
                        <div className="shrink-0 text-right">
                          <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            Total spent
                          </span>
                          <span className="font-display text-lg font-bold text-navy tabular-nums">
                            {formatPaise(trip.total_spent_paise)}
                          </span>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </section>

              <aside className="min-w-0">
                <div className="card p-5">
                  <div className="mb-2">
                    <h2 className="font-display text-lg font-bold text-navy">Recent activity</h2>
                    <p className="mt-0.5 text-xs text-slate-500">Latest bills and repayments across your trips.</p>
                  </div>
                  <ActivityFeed activities={activities} emptyText="Add an expense to see activity here." />
                </div>
              </aside>
            </div>
          )}
        </div>
      )}

      {showCreate ? (
        <CreateTripModal onClose={closeCreate} onCreated={handleTripCreated} />
      ) : null}
    </div>
  );
}
