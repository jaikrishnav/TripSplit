// components/Logo.jsx

import { Link } from 'react-router-dom';
import { Wallet } from 'lucide-react';

export default function Logo({ to = '/', tone = 'dark', className = '' }) {
  const textColor = tone === 'light' ? 'text-white' : 'text-navy';
  return (
    <Link
      to={to}
      className={`inline-flex min-h-[44px] items-center gap-2.5 rounded-xl ${className}`}
      aria-label="TripSplit home"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
        <Wallet size={19} strokeWidth={2.4} aria-hidden="true" />
      </span>
      <span className={`font-display text-lg font-extrabold tracking-tight ${textColor}`}>
        TripSplit
      </span>
    </Link>
  );
}
