// components/ActivityFeed.jsx
// Shared recent activity list used on the dashboard and trip overview.
// Activity is derived by the API from expenses and repayments themselves.

import { Link } from 'react-router-dom';
import { CheckCircle2, Pencil, Plus } from 'lucide-react';
import { formatPaise } from '../lib/money.js';
import { timeAgo } from '../lib/format.js';

const CONFIG = {
  expense_added: { icon: Plus, tile: 'bg-brand-50 text-brand-600' },
  expense_edited: { icon: Pencil, tile: 'bg-amber-50 text-amber-600' },
  settlement_recorded: { icon: CheckCircle2, tile: 'bg-emerald-50 text-emerald-600' },
};

function ActivitySentence({ item }) {
  const actor = <span className="font-semibold text-navy">{item.actor_name}</span>;
  if (item.type === 'settlement_recorded') {
    return (
      <>
        {actor} paid <span className="font-semibold text-navy">{item.counterparty_name}</span>
      </>
    );
  }
  return (
    <>
      {actor} {item.type === 'expense_edited' ? 'edited' : 'added'}{' '}
      <span className="font-semibold text-navy">{item.description}</span>
    </>
  );
}

export default function ActivityFeed({ activities, emptyText = 'No activity yet.' }) {
  if (!activities || activities.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center">
        <p className="text-sm text-slate-500">{emptyText}</p>
      </div>
    );
  }

  return (
    <ul className="space-y-1">
      {activities.map((item) => {
        const config = CONFIG[item.type] || CONFIG.expense_added;
        const Icon = config.icon;
        const target = `/trips/${item.trip_id}?tab=${
          item.type === 'settlement_recorded' ? 'settle' : 'expenses'
        }`;
        return (
          <li key={item.id}>
            <Link
              to={target}
              className="flex items-start gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-slate-50 sm:px-3"
            >
              <span
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${config.tile}`}
                aria-hidden="true"
              >
                <Icon size={17} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm leading-5 text-slate-600">
                  <ActivitySentence item={item} />
                </span>
                <span className="mt-1 block truncate text-xs text-slate-400">
                  {item.trip_name} · {timeAgo(item.created_at)}
                </span>
              </span>
              <span className="shrink-0 pt-0.5 text-sm font-semibold tabular-nums text-navy">
                {formatPaise(item.amount_paise)}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
