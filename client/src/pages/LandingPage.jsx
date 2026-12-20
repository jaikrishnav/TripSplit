// pages/LandingPage.jsx
// Public marketing page. The example card in the hero uses the official
// Arunachal numbers only as a product illustration; live app data comes from
// the API and PostgreSQL.

import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Calculator,
  Check,
  CheckCircle2,
  Clock,
  IndianRupee,
  PieChart,
  QrCode,
  Receipt,
  Scale,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import Logo from '../components/Logo.jsx';
import Avatar from '../components/Avatar.jsx';
import { formatPaise, formatSignedPaise } from '../lib/money.js';

const HERO_BALANCES = [
  { name: 'Aarav', paid: 40000, share: 31200, net: 8800 },
  { name: 'Bhavya', paid: 90000, share: 61200, net: 28800 },
  { name: 'Charan', paid: 111000, share: 61200, net: 49800 },
  { name: 'Diya', paid: 0, share: 87400, net: -87400 },
];

const HERO_TRANSFERS = [
  { from: 'Diya', to: 'Aarav', amount: 8800 },
  { from: 'Diya', to: 'Bhavya', amount: 28800 },
  { from: 'Diya', to: 'Charan', amount: 49800 },
];

const FEATURES = [
  {
    icon: Scale,
    title: 'Exact paise, every time',
    text: 'Every amount is stored as whole paise. Odd splits use the largest-remainder method, so shares always add up to the bill.',
  },
  {
    icon: Users,
    title: 'Equal, subset, or itemized',
    text: 'Split with everyone, only the people who shared a cab, or down to each dish on the table. The payer does not need to be in the split.',
  },
  {
    icon: Receipt,
    title: 'GST-ready bills',
    text: 'Add items with 0%, 5%, 12%, 18%, 28%, or a custom GST rate. Tax rounds half up per item, then splits across its assignees.',
  },
  {
    icon: PieChart,
    title: 'Fewest possible payments',
    text: 'A bitmask dynamic program groups people into as many zero-sum groups as possible, so everyone settles with fewer transfers.',
  },
  {
    icon: QrCode,
    title: 'UPI links and QR codes',
    text: 'Every suggested transfer becomes a UPI payment link and QR code. If someone has no UPI ID, add it right from the settle-up screen.',
  },
  {
    icon: CheckCircle2,
    title: 'Repayment tracker',
    text: 'Mark a transfer as paid in full or in part. Balances, progress bars and suggested payments update immediately. Undo is one tap away.',
  },
];

const STEPS = [
  {
    number: '01',
    icon: Wallet,
    title: 'Create the trip',
    text: 'Name your trip and add the people travelling with you. Add a UPI ID now or later.',
  },
  {
    number: '02',
    icon: Calculator,
    title: 'Add what you spent',
    text: 'Choose equal, subset, or itemized. See each person’s share before you save. Edit or delete any bill later.',
  },
  {
    number: '03',
    icon: Smartphone,
    title: 'Settle in a few taps',
    text: 'Follow the fewest-transfer plan, pay by UPI or cash, and mark it paid. TripSplit keeps the outstanding balances exact.',
  },
];

const INTRO_POINTS = [
  { icon: ShieldCheck, title: 'No lost paise', text: 'Integer math from the database to the screen.' },
  { icon: Clock, title: 'No awkward reminders', text: 'Everyone sees one clear, fair plan.' },
  { icon: Zap, title: 'No spreadsheet evenings', text: 'Add a bill in seconds and move on.' },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-white text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />
          <nav aria-label="Landing navigation" className="hidden items-center gap-7 sm:flex">
            <a href="#features" className="text-sm font-medium text-slate-600 transition-colors hover:text-navy">
              Features
            </a>
            <a
              href="#how-it-works"
              className="text-sm font-medium text-slate-600 transition-colors hover:text-navy"
            >
              How it works
            </a>
          </nav>
          <Link to="/app" className="btn btn-primary px-4">
            Open app
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative isolate overflow-hidden border-b border-slate-200 bg-white">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-brand-50 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-24 bottom-0 h-64 w-64 rounded-full bg-emerald-50/80 blur-3xl"
          />

          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-12 sm:px-6 sm:pb-20 sm:pt-16 lg:grid-cols-[1.02fr_0.98fr] lg:gap-14 lg:pb-24 lg:pt-20">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-2 rounded-full border border-brand-100 bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700">
                <Sparkles size={14} aria-hidden="true" />
                Built for group trips
              </span>
              <h1 className="mt-5 font-display text-4xl font-extrabold leading-[1.08] tracking-tight text-navy sm:text-5xl lg:text-[3.5rem]">
                A smarter way to <span className="text-brand-600">travel together.</span>
              </h1>
              <p className="mt-5 max-w-xl text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
                Split shared costs to the exact paisa, itemize bills with GST, and settle up with the
                fewest possible payments. No spreadsheets. No awkward reminders.
              </p>

              <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                <Link to="/app" className="btn btn-primary px-5 text-base">
                  Start splitting
                  <ArrowRight size={18} aria-hidden="true" />
                </Link>
                <Link to="/app?demo=1" className="btn btn-secondary px-5 text-base">
                  Try the Arunachal example
                </Link>
              </div>

              <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600">
                {['Exact to the paisa', 'Fewest transfers', 'UPI & QR ready'].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <CheckCircle2 size={16} className="text-accent-600" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            {/* Product illustration: the official worked example */}
            <div className="relative mx-auto w-full max-w-md lg:max-w-none" aria-label="Example trip preview">
              <div className="card relative z-10 p-5 sm:p-6">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-600">
                      Example trip
                    </p>
                    <h2 className="mt-1 font-display text-xl font-bold text-navy">
                      Arunachal Road Trip
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">4 friends · 3 expenses</p>
                  </div>
                  <span className="badge bg-emerald-50 text-emerald-700">
                    <CheckCircle2 size={13} aria-hidden="true" />
                    Balanced
                  </span>
                </div>

                <div className="mt-5 rounded-2xl bg-navy px-4 py-4 text-white">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-indigo-200">
                    Total spent
                  </p>
                  <p className="mt-1 font-display text-3xl font-extrabold tabular-nums">
                    {formatPaise(241000)}
                  </p>
                  <p className="mt-1 text-xs text-indigo-200">Settles in just 3 transfers</p>
                </div>

                <div className="mt-4 space-y-3">
                  {HERO_BALANCES.map((person) => (
                    <div key={person.name} className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar name={person.name} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-navy">{person.name}</p>
                          <p className="truncate text-[11px] text-slate-500">
                            Paid {formatPaise(person.paid)} · Share {formatPaise(person.share)}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`badge tabular-nums ${
                          person.net > 0
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {person.net > 0 ? 'Gets back ' : 'Owes '}
                        {formatPaise(Math.abs(person.net))}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card relative z-20 mx-3 -mt-3 p-4 sm:mx-6">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-navy">Fewest payments</p>
                  <span className="badge bg-slate-100 text-slate-600">3 transfers</span>
                </div>
                <ul className="mt-3 space-y-2">
                  {HERO_TRANSFERS.map((transfer) => (
                    <li
                      key={`${transfer.from}-${transfer.to}`}
                      className="flex items-center justify-between gap-3 text-sm"
                    >
                      <span className="flex items-center gap-2 font-medium text-navy">
                        {transfer.from}
                        <ArrowRight size={14} className="text-slate-400" aria-hidden="true" />
                        {transfer.to}
                      </span>
                      <span className="font-semibold tabular-nums text-navy">
                        {formatPaise(transfer.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
                  Net after repayments: {formatSignedPaise(0)} · everyone even
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Product intro */}
        <section className="border-b border-slate-200 bg-slate-50 py-14 sm:py-16">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
                Built for real trips
              </p>
              <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-navy sm:text-3xl">
                Group expenses, minus the group-chat math.
              </h2>
              <p className="mt-3 max-w-lg text-sm leading-6 text-slate-600 sm:text-base sm:leading-7">
                TripSplit keeps every shared bill in one place. It works out each person’s share,
                tracks what has already been repaid, and tells your group exactly who pays whom next.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {INTRO_POINTS.map((point) => {
                const Icon = point.icon;
                return (
                  <div key={point.title} className="card p-4">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                      <Icon size={18} aria-hidden="true" />
                    </span>
                    <h3 className="mt-3 font-display text-sm font-bold text-navy">{point.title}</h3>
                    <p className="mt-1 text-xs leading-5 text-slate-500">{point.text}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="scroll-mt-20 bg-white py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
                Everything a trip needs
              </p>
              <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-navy sm:text-4xl">
                Built for the way friends actually travel.
              </h2>
              <p className="mt-3 text-base leading-7 text-slate-600">
                Six essentials, no clutter. Every feature exists to answer one question: who owes what,
                exactly?
              </p>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <article key={feature.title} className="card flex flex-col p-5 sm:p-6">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                      <Icon size={21} aria-hidden="true" />
                    </span>
                    <h3 className="mt-4 font-display text-base font-bold text-navy">{feature.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{feature.text}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="scroll-mt-20 border-y border-slate-200 bg-slate-50 py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
                How it works
              </p>
              <h2 className="mt-2 font-display text-3xl font-extrabold tracking-tight text-navy sm:text-4xl">
                From first bill to final transfer in three steps.
              </h2>
            </div>

            <ol className="mt-10 grid gap-4 lg:grid-cols-3">
              {STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <li key={step.number} className="card relative p-6">
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm font-extrabold tracking-wider text-brand-600">
                        STEP {step.number}
                      </span>
                      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy text-white">
                        <Icon size={20} aria-hidden="true" />
                      </span>
                    </div>
                    <h3 className="mt-5 font-display text-lg font-bold text-navy">{step.title}</h3>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{step.text}</p>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* CTA */}
        <section className="bg-white py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="relative overflow-hidden rounded-3xl bg-navy px-6 py-12 text-center text-white sm:px-12 sm:py-16">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full border border-white/10"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-20 -left-10 h-56 w-56 rounded-full border border-white/10"
              />
              <div className="relative mx-auto max-w-2xl">
                <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-indigo-100">
                  <IndianRupee size={14} aria-hidden="true" />
                  Free to use. No sign-up needed.
                </span>
                <h2 className="mt-5 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
                  Your next trip deserves fewer maths debates.
                </h2>
                <p className="mt-4 text-base leading-7 text-indigo-100">
                  Create a trip, add the bills, and let TripSplit find the shortest path to settled.
                </p>
                <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
                  <Link to="/app" className="btn bg-white px-5 text-base text-navy hover:bg-indigo-50">
                    Open TripSplit
                    <ArrowRight size={18} aria-hidden="true" />
                  </Link>
                  <Link
                    to="/app?demo=1"
                    className="btn border border-white/25 bg-transparent px-5 text-base text-white hover:bg-white/10"
                  >
                    Load the Arunachal demo
                  </Link>
                </div>
                <p className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-indigo-200">
                  <span className="inline-flex items-center gap-1.5">
                    <Check size={14} aria-hidden="true" /> Exact paise math
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Check size={14} aria-hidden="true" /> Real PostgreSQL storage
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Check size={14} aria-hidden="true" /> Works on mobile
                  </span>
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div>
            <Logo />
            <p className="mt-1 text-sm text-slate-500">A smarter way to travel together.</p>
          </div>
          <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600">
            <a href="#features" className="transition-colors hover:text-navy">
              Features
            </a>
            <a href="#how-it-works" className="transition-colors hover:text-navy">
              How it works
            </a>
            <Link to="/app" className="font-semibold text-brand-700 transition-colors hover:text-brand-800">
              Open app
            </Link>
          </nav>
        </div>
        <div className="mx-auto mt-6 max-w-6xl border-t border-slate-100 px-4 pt-5 text-xs text-slate-400 sm:px-6">
          Built for the CodeChef VIT Chennai Web Dev recruitment task · The Arunachal Trip Expense
          Splitter.
        </div>
      </footer>
    </div>
  );
}
