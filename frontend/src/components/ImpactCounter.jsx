import React from 'react';
import { Utensils, Heart, Recycle, Zap, Clock } from 'lucide-react';

const ImpactItem = ({ icon: Icon, value, label, color }) => (
  <div className="flex flex-col items-center p-4 text-center group">
    <div className={`p-4 rounded-2xl bg-${color}-100 dark:bg-${color}-900/20 text-${color}-600 dark:text-${color}-400 mb-4 transition-transform group-hover:scale-110 duration-300`}>
      <Icon className="w-8 h-8" />
    </div>
    <div className="text-3xl font-black text-slate-900 dark:text-white mb-1">{value}</div>
    <div className="text-sm font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{label}</div>
  </div>
);

const ImpactCounter = () => {
  return (
    <div className="bg-white dark:bg-slate-900 py-12 border-y border-slate-200 dark:border-slate-800">
      <div className="container mx-auto px-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-8">
          <ImpactItem icon={Utensils} value="14,580+" label="Meals Rescued" color="emerald" />
          <ImpactItem icon={Heart} value="48" label="Active NGOs" color="rose" />
          <ImpactItem icon={Recycle} value="7,290 kg" label="Waste Diverted" color="blue" />
          <ImpactItem icon={Clock} value="42 min" label="Avg Pickup" color="amber" />
        </div>
      </div>
    </div>
  );
};

export default ImpactCounter;
