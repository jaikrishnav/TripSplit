// components/SplitBadge.jsx

import { SPLIT_TYPE_LABELS } from '../lib/format.js';

const STYLES = {
  equal: 'bg-brand-50 text-brand-700',
  subset: 'bg-amber-50 text-amber-700',
  itemized: 'bg-emerald-50 text-emerald-700',
};

export default function SplitBadge({ type }) {
  return (
    <span className={`badge ${STYLES[type] || 'bg-slate-100 text-slate-600'}`}>
      {SPLIT_TYPE_LABELS[type] || type}
    </span>
  );
}
