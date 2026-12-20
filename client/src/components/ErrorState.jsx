// components/ErrorState.jsx

import { AlertCircle, RefreshCw } from 'lucide-react';

export default function ErrorState({
  title = 'Something went wrong',
  message = 'We could not load this data. Please try again.',
  onRetry,
}) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center" role="alert">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-50 text-danger-600">
        <AlertCircle size={26} aria-hidden="true" />
      </div>
      <h2 className="mt-4 font-display text-xl font-bold text-navy">{title}</h2>
      <p className="mt-2 max-w-md text-sm leading-6 text-slate-600">{message}</p>
      {onRetry ? (
        <button type="button" className="btn btn-primary mt-5" onClick={onRetry}>
          <RefreshCw size={16} aria-hidden="true" />
          Retry
        </button>
      ) : null}
    </div>
  );
}
