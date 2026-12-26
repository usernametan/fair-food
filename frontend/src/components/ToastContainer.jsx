import React, { useEffect } from 'react';
import { ShieldCheck, KeyRound, AlertTriangle, Info, X } from 'lucide-react';
import { useNotifications } from '../context/NotificationContext';

const ToastItem = ({ toast, onDismiss }) => {
  useEffect(() => {
    const timer = setTimeout(() => {
      onDismiss(toast.id);
    }, 5000);
    return () => clearTimeout(timer);
  }, [toast.id, onDismiss]);

  const getStyle = (type) => {
    switch (type) {
      case 'allocation':
        return {
          icon: <ShieldCheck className="w-5 h-5 text-emerald-500" />,
          border: 'border-emerald-500/30',
          bg: 'bg-emerald-50/90 dark:bg-emerald-950/90'
        };
      case 'otp':
        return {
          icon: <KeyRound className="w-5 h-5 text-blue-500" />,
          border: 'border-blue-500/30',
          bg: 'bg-blue-50/90 dark:bg-blue-950/90'
        };
      case 'expiry':
        return {
          icon: <AlertTriangle className="w-5 h-5 text-amber-500" />,
          border: 'border-amber-500/30',
          bg: 'bg-amber-50/90 dark:bg-amber-950/90'
        };
      default:
        return {
          icon: <Info className="w-5 h-5 text-purple-500" />,
          border: 'border-purple-500/30',
          bg: 'bg-purple-50/90 dark:bg-purple-950/90'
        };
    }
  };

  const style = getStyle(toast.type);

  return (
    <div className={`flex items-start gap-3 w-84 sm:w-96 p-4 rounded-2xl shadow-xl backdrop-blur-md border ${style.border} ${style.bg} animate-in fade-in slide-in-from-bottom-4 transition-all duration-300`}>
      <div className="shrink-0 mt-0.5">{style.icon}</div>
      <div className="flex-1 min-w-0">
        <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">{toast.title}</h4>
        <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">{toast.message}</p>
      </div>
      <button 
        onClick={() => onDismiss(toast.id)}
        className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800/50 transition-colors"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

const ToastContainer = () => {
  const { toasts, dismissToast } = useNotifications();

  if (!toasts || toasts.length === 0) return null;

  return (
    <div className="fixed bottom-6 right-6 z-[100] flex flex-col gap-3 pointer-events-auto">
      {toasts.map(toast => (
        <ToastItem key={toast.id} toast={toast} onDismiss={dismissToast} />
      ))}
    </div>
  );
};

export default ToastContainer;
