// components/trip/OverviewTab.jsx
// Balance dashboard: total spent, per-person paid/share/net table with clear
// "Gets back" / "Owes" badges, Paid vs Share chart, and a diverging balance chart.
// Net = paid - share (raw). Balance now = net + repayments (outstanding).

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, IndianRupee, Receipt, TrendingUp, Users, Wallet } from 'lucide-react';
import Avatar from '../Avatar.jsx';
import EmptyState from '../EmptyState.jsx';
import { formatPaise, formatSignedPaise } from '../../lib/money.js';

function BalanceBadge({ outstanding }) {
  if (outstanding > 0) {
    return (
      <span className="badge bg-emerald-50 text-emerald-700 tabular-nums">
        Gets back {formatPaise(outstanding)}
      </span>
    );
  }
  if (outstanding < 0) {
    return (
      <span className="badge bg-rose-50 text-rose-700 tabular-nums">
        Owes {formatPaise(-outstanding)}
      </span>
    );
  }
  return <span className="badge bg-slate-100 text-slate-600">Settled up</span>;
}

function ChartTooltipStyle() {
  return {
    borderRadius: 12,
    border: '1px solid #E2E8F0',
    boxShadow: '0 12px 30px -16px rgba(11, 20, 55, 0.3)',
    fontSize: 12,
    padding: '10px 12px',
  };
}

export default function OverviewTab({ participants, expenses, balances, plan, onAddExpense, onGoToTab }) {
  if (participants.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="Start with your travel crew"
        description="Add the people on this trip. Once they are in, you can record expenses and TripSplit will work out who owes whom."
        action={
          <button type="button" className="btn btn-primary" onClick={() => onGoToTab('people')}>
            <Users size={17} aria-hidden="true" />
            Add people
          </button>
        }
      />
    );
  }

  if (expenses.length === 0) {
    return (
      <EmptyState
        icon={Receipt}
        title="No balances yet"
        description="Add the first expense and this dashboard will show who paid, who owes, and the fewest transfers that settle everything."
        action={
          <button type="button" className="btn btn-primary" onClick={onAddExpense}>
            <Receipt size={17} aria-hidden="true" />
            Add first expense
          </button>
        }
      />
    );
  }

  const people = balances.perParticipant;
  const totalSpentPaise = balances.totalSpentPaise;
  const totalSettledPaise = balances.totalSettledPaise || 0;
  const outstandingTotalPaise = plan.outstandingTotalPaise || 0;

  // Visible self-check: these two sums must be exactly zero.
  const netSum = people.reduce((sum, person) => sum + person.net, 0);
  const outstandingSum = people.reduce((sum, person) => sum + person.outstanding, 0);

  const paidVsShareData = people.map((person) => ({
    id: person.id,
    name: person.name,
    paid: person.paid,
    share: person.share,
  }));

  const netChartData = people.map((person) => ({
    id: person.id,
    name: person.name,
    outstanding: person.outstanding,
  }));

  return (
    <div className="space-y-5">
      {/* Summary cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium text-slate-500">Total spent</p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <IndianRupee size={18} aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-extrabold tracking-tight text-navy tabular-nums sm:text-3xl">
            {formatPaise(totalSpentPaise)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Across {expenses.length} expense{expenses.length === 1 ? '' : 's'}</p>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium text-slate-500">Still to settle</p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <TrendingUp size={18} aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-extrabold tracking-tight text-navy tabular-nums sm:text-3xl">
            {formatPaise(outstandingTotalPaise)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {plan.allSettled
              ? 'Everyone is settled up'
              : `In ${plan.transfers.length} suggested payment${plan.transfers.length === 1 ? '' : 's'}`}
          </p>
        </div>

        <div className="card p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium text-slate-500">Repayments recorded</p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Wallet size={18} aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 font-display text-2xl font-extrabold tracking-tight text-navy tabular-nums sm:text-3xl">
            {formatPaise(totalSettledPaise)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Settled so far across the group</p>
        </div>
      </div>

      {/* Balance table / cards */}
      <section className="card min-w-0 overflow-hidden" aria-labelledby="balances-heading">
        <div className="border-b border-slate-100 px-5 py-4 sm:px-6">
          <h2 id="balances-heading" className="font-display text-lg font-bold text-navy">
            Who owes whom?
          </h2>
          <p className="mt-1 text-sm leading-6 text-slate-500">
            <span className="font-medium text-slate-600">Net = paid − share.</span> Recorded repayments
            adjust what is still owed. Positive gets back; negative owes.
          </p>
        </div>

        {/* Desktop table */}
        <div className="hidden md:block">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wider text-slate-400">
                <th scope="col" className="px-5 py-3 font-semibold sm:px-6">Person</th>
                <th scope="col" className="px-3 py-3 text-right font-semibold">Paid</th>
                <th scope="col" className="px-3 py-3 text-right font-semibold">Actual share</th>
                <th scope="col" className="px-3 py-3 text-right font-semibold">Net</th>
                <th scope="col" className="px-5 py-3 text-right font-semibold sm:px-6">Balance now</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {people.map((person) => (
                <tr key={person.id} className="transition-colors hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 sm:px-6">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={person.name} size="sm" />
                      <span className="truncate font-semibold text-navy">{person.name}</span>
                    </div>
                  </td>
                  <td className="px-3 py-3.5 text-right tabular-nums text-slate-700">{formatPaise(person.paid)}</td>
                  <td className="px-3 py-3.5 text-right tabular-nums text-slate-700">{formatPaise(person.share)}</td>
                  <td
                    className={`px-3 py-3.5 text-right font-semibold tabular-nums ${
                      person.net > 0 ? 'text-emerald-700' : person.net < 0 ? 'text-rose-700' : 'text-slate-500'
                    }`}
                  >
                    {formatSignedPaise(person.net)}
                  </td>
                  <td className="px-5 py-3.5 text-right sm:px-6">
                    <BalanceBadge outstanding={person.outstanding} />
                    {person.settledSoFar !== 0 ? (
                      <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                        Settled so far {formatSignedPaise(person.settledSoFar)}
                      </p>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-200 bg-slate-50/70 font-semibold text-navy">
                <td className="px-5 py-3.5 sm:px-6">Total</td>
                <td className="px-3 py-3.5 text-right tabular-nums">{formatPaise(totalSpentPaise)}</td>
                <td className="px-3 py-3.5 text-right tabular-nums">{formatPaise(totalSpentPaise)}</td>
                <td className="px-3 py-3.5 text-right tabular-nums">{formatSignedPaise(netSum)}</td>
                <td className="px-5 py-3.5 text-right tabular-nums sm:px-6">{formatSignedPaise(outstandingSum)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Mobile cards */}
        <div className="space-y-3 p-4 md:hidden">
          {people.map((person) => (
            <div key={person.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <Avatar name={person.name} size="sm" />
                  <span className="truncate font-semibold text-navy">{person.name}</span>
                </div>
                <BalanceBadge outstanding={person.outstanding} />
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 px-3 py-2.5 text-xs">
                <div>
                  <dt className="text-slate-400">Paid</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-navy">{formatPaise(person.paid)}</dd>
                </div>
                <div>
                  <dt className="text-slate-400">Share</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-navy">{formatPaise(person.share)}</dd>
                </div>
                <div className="text-right">
                  <dt className="text-slate-400">Net</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums text-navy">{formatSignedPaise(person.net)}</dd>
                </div>
              </dl>
              {person.settledSoFar !== 0 ? (
                <p className="mt-2 text-[11px] text-slate-500 tabular-nums">
                  Settled so far {formatSignedPaise(person.settledSoFar)} · after repayments{' '}
                  {formatSignedPaise(person.outstanding)}
                </p>
              ) : null}
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-4 py-3 text-sm font-semibold text-navy">
            <span>Totals</span>
            <span className="tabular-nums">
              Paid {formatPaise(totalSpentPaise)} · Net {formatSignedPaise(netSum)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-5 py-4 sm:px-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 tabular-nums">
            <CheckCircle2 size={14} aria-hidden="true" />
            Sum of nets = {formatPaise(netSum)}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600 tabular-nums">
            Outstanding sum = {formatPaise(outstandingSum)}
          </span>
        </div>
      </section>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card min-w-0 p-5 sm:p-6" aria-labelledby="paid-share-chart-heading">
          <h2 id="paid-share-chart-heading" className="font-display text-base font-bold text-navy sm:text-lg">
            Paid vs actual share
          </h2>
          <p className="mt-1 text-sm text-slate-500">What each person paid compared with what they used.</p>
          <div className="mt-4 h-64 w-full min-w-0 sm:h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={paidVsShareData} margin={{ top: 6, right: 6, left: -8, bottom: 0 }} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickLine={false}
                  axisLine={false}
                  interval={0}
                />
                <YAxis
                  tickFormatter={(value) => formatPaise(value)}
                  tick={{ fontSize: 10, fill: '#64748B' }}
                  tickLine={false}
                  axisLine={false}
                  width={62}
                />
                <Tooltip
                  formatter={(value, name) => [formatPaise(value), name === 'paid' ? 'Paid' : 'Actual share']}
                  contentStyle={ChartTooltipStyle()}
                  labelStyle={{ color: '#0B1437', fontWeight: 600, marginBottom: 4 }}
                  cursor={{ fill: 'rgba(79, 70, 229, 0.06)' }}
                />
                <Legend
                  iconType="circle"
                  iconSize={8}
                  formatter={(value) => (value === 'paid' ? 'Paid' : 'Actual share')}
                  wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
                />
                <Bar dataKey="paid" name="paid" fill="#4F46E5" radius={[6, 6, 0, 0]} maxBarSize={28} />
                <Bar dataKey="share" name="share" fill="#CBD5E1" radius={[6, 6, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="card min-w-0 p-5 sm:p-6" aria-labelledby="net-chart-heading">
          <h2 id="net-chart-heading" className="font-display text-base font-bold text-navy sm:text-lg">
            Net balance after repayments
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Emerald bars get money back. Rose bars owe money. Everything must balance to zero.
          </p>
          <div className="mt-4 h-64 w-full min-w-0 sm:h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={netChartData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
                <XAxis
                  type="number"
                  tickFormatter={(value) => formatPaise(value)}
                  tick={{ fontSize: 10, fill: '#64748B' }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={64}
                  tick={{ fontSize: 11, fill: '#334155' }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  formatter={(value) => [formatSignedPaise(value), 'Balance now']}
                  contentStyle={ChartTooltipStyle()}
                  labelStyle={{ color: '#0B1437', fontWeight: 600, marginBottom: 4 }}
                  cursor={{ fill: 'rgba(79, 70, 229, 0.06)' }}
                />
                <ReferenceLine x={0} stroke="#94A3B8" strokeWidth={1} />
                <Bar dataKey="outstanding" radius={[4, 4, 4, 4]} maxBarSize={22}>
                  {netChartData.map((entry) => (
                    <Cell
                      key={entry.id}
                      fill={entry.outstanding > 0 ? '#10B981' : entry.outstanding < 0 ? '#E11D48' : '#CBD5E1'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
}
