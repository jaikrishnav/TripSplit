// pages/NotFoundPage.jsx

import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import Logo from '../components/Logo.jsx';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12 text-center">
      <Logo />
      <div className="card mt-8 w-full max-w-md p-8">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-600">
          <Compass size={26} aria-hidden="true" />
        </div>
        <p className="mt-4 font-display text-sm font-bold tracking-wider text-brand-600">404</p>
        <h1 className="mt-1 font-display text-2xl font-extrabold text-navy">This road is not on the map.</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          The page you are looking for does not exist or may have moved.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link to="/" className="btn btn-secondary">
            <ArrowLeft size={16} aria-hidden="true" />
            Home
          </Link>
          <Link to="/app" className="btn btn-primary">
            Open dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
