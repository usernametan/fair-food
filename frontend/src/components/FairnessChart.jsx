import React from 'react';

const FairnessChart = ({ data }) => {
  return (
    <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
      <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6">NGO Distribution Equity</h3>
      <div className="space-y-6">
        {data.map((ngo, idx) => (
          <div key={idx} className="space-y-2">
            <div className="flex justify-between items-center text-sm">
              <span className="font-medium text-slate-700 dark:text-slate-300">{ngo.name}</span>
              <span className="text-slate-500">{ngo.received} / {ngo.capacity} meals</span>
            </div>
            <div className="h-3 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div 
                className={`h-full rounded-full transition-all duration-1000 ${
                  ngo.equity_ratio > 0.9 ? 'bg-emerald-500' : 
                  ngo.equity_ratio > 0.8 ? 'bg-blue-500' : 'bg-amber-500'
                }`}
                style={{ width: `${ngo.equity_ratio * 100}%` }}
              ></div>
            </div>
            <div className="flex justify-end">
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                ngo.equity_ratio > 0.9 ? 'bg-emerald-100 text-emerald-700' : 
                ngo.equity_ratio > 0.8 ? 'bg-blue-100 text-blue-700' : 'bg-amber-100 text-amber-700'
              }`}>
                {Math.round(ngo.equity_ratio * 100)}% Equity
              </span>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-8 pt-6 border-t dark:border-slate-800">
        <p className="text-xs text-slate-500 leading-relaxed italic">
          * Equity ratio compares historical meals received against declared daily capacity and verified need index.
        </p>
      </div>
    </div>
  );
};

export default FairnessChart;
