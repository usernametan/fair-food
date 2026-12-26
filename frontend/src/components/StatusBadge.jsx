import React from 'react';

const STATUS_CONFIG = {
  batch: {
    open: { label: 'Open', color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' },
    partially_allocated: { label: 'Partial', color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' },
    allocated: { label: 'Allocated', color: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400' },
    awaiting_confirmation: { label: 'Awaiting', color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' },
    confirmed: { label: 'Confirmed', color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' },
    collected: { label: 'Collected', color: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400' },
    expired: { label: 'Expired', color: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400' },
    cancelled: { label: 'Cancelled', color: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-500' },
  },
  allocation: {
    pending: { label: 'Pending', color: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400' },
    allocated: { label: 'Allocated', color: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400' },
    confirmed: { label: 'Confirmed', color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' },
    declined: { label: 'Declined', color: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400' },
    collected: { label: 'Collected', color: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400' },
    no_show: { label: 'No Show', color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' },
  },
  dietary: {
    veg: { label: 'Veg', color: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 border-green-500/30' },
    non_veg: { label: 'Non-Veg', color: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 border-red-500/30' },
    vegan: { label: 'Vegan', color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border-emerald-500/30' },
    mixed: { label: 'Mixed', color: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400 border-orange-500/30' },
  },
};

const StatusBadge = ({ status, variant = 'batch' }) => {
  const config = STATUS_CONFIG[variant]?.[status] || STATUS_CONFIG.batch[status];
  if (!config) return null;

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${config.color}`}>
      {config.label}
    </span>
  );
};

export default StatusBadge;
