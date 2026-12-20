// components/EmptyState.jsx

export default function EmptyState({ icon: Icon, title, description, action, className = '' }) {
  return (
    <div className={`card flex flex-col items-center px-6 py-12 text-center ${className}`}>
      {Icon ? (
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-600">
          <Icon size={26} aria-hidden="true" />
        </div>
      ) : null}
      <h2 className="mt-4 font-display text-xl font-bold text-navy">{title}</h2>
      {description ? (
        <p className="mt-2 max-w-md text-sm leading-6 text-slate-600">{description}</p>
      ) : null}
      {action ? <div className="mt-5 flex flex-col gap-2 sm:flex-row">{action}</div> : null}
    </div>
  );
}
