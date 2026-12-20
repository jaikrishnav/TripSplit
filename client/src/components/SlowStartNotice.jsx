// components/SlowStartNotice.jsx
// Appears when the first API request takes more than 4 seconds (free-tier cold start).

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { subscribeToSlowStart } from '../lib/api.js';

export default function SlowStartNotice() {
  const [visible, setVisible] = useState(false);

  useEffect(() => subscribeToSlowStart(setVisible), []);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 bottom-24 z-[130] mx-auto flex max-w-md items-start gap-3 rounded-2xl border border-brand-100 bg-white px-4 py-3 shadow-lift animate-toast-in sm:bottom-6 sm:left-auto sm:right-6 sm:mx-0"
    >
      <Loader2 size={18} className="mt-0.5 shrink-0 animate-spin text-brand-600" aria-hidden="true" />
      <div>
        <p className="text-sm font-semibold text-navy">Waking up the server...</p>
        <p className="mt-0.5 text-xs leading-5 text-slate-500">
          The free server can take up to a minute to start. Your data is safe.
        </p>
      </div>
    </div>
  );
}
