// components/AppShell.jsx
// Navigation shell for the app pages: fixed sidebar on desktop, compact top bar
// plus bottom navigation on mobile.

import { Link, NavLink, Outlet } from 'react-router-dom';
import { Globe, Home, LayoutDashboard, Plus, PlusCircle, Sparkles } from 'lucide-react';
import Logo from './Logo.jsx';

const sideLinkClass = ({ isActive }) =>
  `flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors ${
    isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-50 hover:text-navy'
  }`;

const mobileLinkClass = ({ isActive }) =>
  `flex min-h-[56px] flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
    isActive ? 'text-brand-700' : 'text-slate-500 hover:text-navy'
  }`;

export default function AppShell() {
  return (
    <div className="min-h-screen bg-slate-50">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="px-5 py-5">
          <Logo to="/app" />
        </div>

        <nav aria-label="Main navigation" className="flex-1 space-y-1 px-3 py-2">
          <NavLink to="/app" end className={sideLinkClass}>
            <LayoutDashboard size={18} aria-hidden="true" />
            Dashboard
          </NavLink>
          <Link
            to="/app?new=1"
            className="flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-navy"
          >
            <PlusCircle size={18} aria-hidden="true" />
            New trip
          </Link>
        </nav>

        <div className="p-4">
          <div className="rounded-2xl bg-navy p-4 text-white">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
              <Sparkles size={14} aria-hidden="true" />
              TripSplit tip
            </div>
            <p className="mt-2 text-sm leading-6 text-indigo-100">
              Add UPI IDs in People to turn every settlement into a QR code.
            </p>
          </div>
          <Link
            to="/"
            className="mt-2 flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm font-medium text-slate-500 transition-colors hover:bg-slate-50 hover:text-navy"
          >
            <Globe size={16} aria-hidden="true" />
            Back to home
          </Link>
        </div>
      </aside>

      {/* Main column */}
      <div className="min-h-screen min-w-0 lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:hidden">
          <Logo to="/app" />
          <Link to="/app?new=1" className="btn btn-secondary px-3">
            <Plus size={16} aria-hidden="true" />
            New trip
          </Link>
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        <NavLink to="/" end className={mobileLinkClass}>
          <Home size={19} aria-hidden="true" />
          Home
        </NavLink>
        <NavLink to="/app" end className={mobileLinkClass}>
          <LayoutDashboard size={19} aria-hidden="true" />
          Dashboard
        </NavLink>
        <Link
          to="/app?new=1"
          className="flex min-h-[56px] flex-col items-center justify-center gap-1 text-[11px] font-semibold text-slate-500 transition-colors hover:text-navy"
        >
          <PlusCircle size={19} aria-hidden="true" />
          New trip
        </Link>
      </nav>
    </div>
  );
}
