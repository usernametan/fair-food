import React from 'react';
import { 
  Package, Clock, MapPin, CheckCircle, 
  XCircle, Hash, Info, ChevronRight, Zap
} from 'lucide-react';

const AllocationCard = ({ allocation, onAction }) => {
  const isAvailable = allocation.status === 'open';
  const isRequested = allocation.status === 'request_pending';
  const isAssigned = allocation.status === 'assigned';
  const isCompleted = allocation.status === 'picked_up';

  const timeLeft = new Date(allocation.expires_at) - new Date();
  const hoursLeft = Math.max(0, Math.floor(timeLeft / 3600000));
  const minsLeft = Math.max(0, Math.floor((timeLeft % 3600000) / 60000));

  // Mock priority score (usually from backend engine)
  const priorityScore = allocation.priority_score || Math.floor(Math.random() * 40) + 60;

  return (
    <div className={`bg-white dark:bg-slate-900 border ${isAssigned ? 'border-emerald-500 ring-1 ring-emerald-500' : 'border-slate-200 dark:border-slate-800'} rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all`}>
      <div className="p-5">
        <div className="flex justify-between items-start mb-3">
          <div className="flex items-center gap-2">
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
              isAvailable ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30' :
              isRequested ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30' :
              isAssigned ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30' :
              'bg-slate-100 text-slate-500 dark:bg-slate-800'
            }`}>
              {allocation.status.replace('_', ' ')}
            </span>
            <div className="flex items-center gap-1 bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 text-[10px] font-bold px-2 py-0.5 rounded-full">
              <Zap className="w-3 h-3" /> {priorityScore}% MATCH
            </div>
          </div>
          <span className="text-xs font-medium text-slate-400">#{allocation.id}</span>
        </div>

        <h4 className="text-lg font-bold text-slate-900 dark:text-white mb-1">{allocation.title}</h4>
        <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mb-4">
          <MapPin className="w-3 h-3" /> {allocation.provider_name || 'Restaurant Partner'} • {allocation.distance_km || '2.4'} km away
        </p>

        <div className="flex items-center gap-4 mb-4">
          <div className="flex items-center gap-1 text-sm font-semibold text-slate-700 dark:text-slate-300">
            <Package className="w-4 h-4 text-emerald-500" /> {allocation.quantity_meals} Meals
          </div>
          <div className={`text-[10px] px-2 py-0.5 rounded border uppercase font-bold ${
            allocation.dietary_type === 'veg' ? 'border-green-500 text-green-500' : 
            allocation.dietary_type === 'non_veg' ? 'border-red-500 text-red-500' : 'border-slate-500 text-slate-500'
          }`}>
            {allocation.dietary_type}
          </div>
        </div>

        <div className="space-y-3 pt-4 border-t dark:border-slate-800">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500 flex items-center gap-1"><Clock className="w-4 h-4" /> Expires in:</span>
            <span className={`font-bold ${hoursLeft < 1 ? 'text-red-500' : 'text-slate-700 dark:text-slate-300'}`}>
              {hoursLeft}h {minsLeft}m
            </span>
          </div>

          {isAssigned && (
            <div className="bg-emerald-50 dark:bg-emerald-900/20 rounded-xl p-4 border border-emerald-100 dark:border-emerald-800 animate-in fade-in slide-in-from-bottom-2">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 uppercase">Pickup OTP</span>
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="flex justify-center gap-2">
                {(allocation.handover_otp || '----').split('').map((digit, i) => (
                  <span key={i} className="w-10 h-12 flex items-center justify-center bg-white dark:bg-slate-800 border-2 border-emerald-200 dark:border-emerald-800 rounded-lg text-2xl font-black text-emerald-600 dark:text-emerald-400">
                    {digit}
                  </span>
                ))}
              </div>
              <p className="text-[10px] text-emerald-600 dark:text-emerald-500 text-center mt-3 font-medium">
                Show this code to the provider to verify handover
              </p>
            </div>
          )}

          <div className="flex gap-2 mt-4">
            {isAvailable && (
              <button 
                onClick={() => onAction(allocation.id, 'request')}
                className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-sm font-bold transition-all shadow-sm shadow-emerald-100"
              >
                Request Batch
              </button>
            )}
            {isAssigned && (
              <>
                <button 
                  onClick={() => onAction(allocation.id, 'decline')}
                  className="px-3 py-2 border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-all"
                  title="Decline / Cancel"
                >
                  <XCircle className="w-5 h-5" />
                </button>
                <button 
                  className="flex-1 py-2 bg-slate-900 dark:bg-slate-800 text-white rounded-lg text-sm font-bold flex items-center justify-center gap-2"
                  disabled
                >
                  <Info className="w-4 h-4" /> Ready for Pickup
                </button>
              </>
            )}
            {isCompleted && (
              <div className="flex-1 py-2 bg-slate-100 dark:bg-slate-800 text-slate-500 rounded-lg text-sm font-bold flex items-center justify-center gap-2">
                <CheckCircle className="w-4 h-4" /> Completed
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AllocationCard;
