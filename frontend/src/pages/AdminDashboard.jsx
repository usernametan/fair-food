import React, { useState, useEffect } from 'react';
import { 
  BarChart3, Users, Leaf, Timer, 
  RefreshCw, Search, ArrowUpRight, 
  ShieldCheck, AlertCircle, FileText,
  Zap, Download
} from 'lucide-react';
import { adminApi } from '../api/client';
import { MOCK_ANALYTICS } from '../data/mockAnalytics';
import FairnessChart from '../components/FairnessChart';

const StatCard = ({ title, value, icon: Icon, color, subValue, trend }) => (
  <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
    <div className="flex items-center justify-between mb-4">
      <div className={`p-3 rounded-xl bg-${color}-100 dark:bg-${color}-900/20 text-${color}-600 dark:text-${color}-400`}>
        <Icon className="w-6 h-6" />
      </div>
      {trend && (
        <span className={`flex items-center text-xs font-bold ${trend > 0 ? 'text-emerald-500' : 'text-red-500'}`}>
          {trend > 0 ? '+' : ''}{trend}% <ArrowUpRight className="w-3 h-3 ml-0.5" />
        </span>
      )}
    </div>
    <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{title}</p>
    <h3 className="text-2xl font-bold mt-1 text-slate-900 dark:text-white">{value}</h3>
    {subValue && <p className="text-xs text-slate-400 mt-1">{subValue}</p>}
  </div>
);

const AdminDashboard = () => {
  const [analytics, setAnalytics] = useState(MOCK_ANALYTICS);
  const [searchQuery, setSearchQuery] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRerunAllocation = async () => {
    setIsRefreshing(true);
    try {
      await adminApi.rerunAllocation();
      // Simulate engine update
      setTimeout(() => {
        setAnalytics(prev => ({
          ...prev,
          fairness_equity_score: Math.min(100, prev.fairness_equity_score + 1),
          audit_logs: [
            { 
              id: 'AL-' + Math.floor(Math.random() * 1000 + 1100), 
              batch_id: 'B-' + Math.floor(Math.random() * 100 + 900), 
              provider: 'System Engine', 
              taker: 'Optimizing...', 
              meals: 0, 
              score: 100, 
              status: 'allocating', 
              timestamp: new Date().toISOString() 
            },
            ...prev.audit_logs
          ]
        }));
        setIsRefreshing(false);
      }, 1500);
    } catch (err) {
      setIsRefreshing(false);
    }
  };

  const filteredLogs = analytics.audit_logs.filter(log => 
    log.provider.toLowerCase().includes(searchQuery.toLowerCase()) || 
    log.taker.toLowerCase().includes(searchQuery.toLowerCase()) ||
    log.batch_id.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-20">
      <div className="bg-white dark:bg-slate-900 border-b dark:border-slate-800 py-8 px-4">
        <div className="container mx-auto">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <h1 className="text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-3">
                Admin Console <span className="text-sm font-normal px-2 py-1 bg-amber-100 text-amber-700 dark:bg-amber-900/30 rounded-lg">Platform Supervisor</span>
              </h1>
              <p className="text-slate-500 dark:text-slate-400 mt-1">Monitoring fairness, equity, and global food rescue metrics.</p>
            </div>
            <div className="flex gap-3">
              <button className="flex items-center gap-2 px-4 py-2 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 rounded-xl font-bold hover:bg-slate-50 transition-all">
                <Download className="w-4 h-4" /> Export Data
              </button>
              <button 
                onClick={handleRerunAllocation}
                disabled={isRefreshing}
                className="flex items-center gap-2 px-6 py-2 bg-slate-900 dark:bg-emerald-600 text-white rounded-xl font-bold shadow-lg transition-all hover:scale-105 active:scale-95 disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} /> 
                {isRefreshing ? 'Re-running Engine...' : 'Rerun Fairness Engine'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-8">
            <StatCard title="Total Meals Rescued" value={analytics.total_meals_rescued.toLocaleString()} icon={BarChart3} color="emerald" trend={12} />
            <StatCard title="Active Network" value={`${analytics.active_providers}P / ${analytics.active_takers}T`} icon={Users} color="blue" subValue="Providers vs Takers" />
            <StatCard title="Fairness Equity Score" value={`${analytics.fairness_equity_score}%`} icon={Zap} color="amber" subValue="Target: 95% Equity" />
            <StatCard title="CO2 Saved (kg)" value={analytics.co2_saved_kg.toLocaleString()} icon={Leaf} color="emerald" subValue="Environmental impact" />
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 mt-8">
        <div className="grid lg:grid-cols-3 gap-8">
          <div className="lg:col-span-1">
            <FairnessChart data={analytics.ngo_distribution} />
            
            <div className="mt-8 p-6 bg-slate-900 rounded-2xl text-white relative overflow-hidden">
              <div className="relative z-10">
                <div className="flex items-center gap-2 text-amber-400 mb-3">
                  <ShieldCheck className="w-5 h-5" />
                  <span className="text-xs font-bold uppercase tracking-widest">CP-SAT Optimizer</span>
                </div>
                <h4 className="text-lg font-bold mb-2">Hidden Equity Logic</h4>
                <p className="text-sm text-slate-400 mb-4 leading-relaxed">
                  The fairness engine currently uses a Gini-coefficient minimization strategy to ensure food is not monopolized by larger NGOs.
                </p>
                <div className="flex items-center justify-between text-xs font-mono bg-slate-800 p-3 rounded-lg">
                  <span className="text-slate-500">Current Gini:</span>
                  <span className="text-emerald-400 font-bold">{analytics.gini_coefficient}</span>
                </div>
              </div>
              <div className="absolute -bottom-6 -right-6 opacity-10">
                <RefreshCw className="w-32 h-32" />
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
              <div className="p-6 border-b dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-slate-400" />
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">Live Allocation Audit</h3>
                </div>
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input 
                    type="text" 
                    placeholder="Filter audit logs..."
                    className="pl-9 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border-none rounded-xl outline-none focus:ring-2 focus:ring-emerald-500 text-sm w-full md:w-64"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
              </div>
              
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 text-[10px] uppercase font-bold tracking-wider">
                      <th className="px-6 py-4">Audit ID</th>
                      <th className="px-6 py-4">Entity Pair</th>
                      <th className="px-6 py-4">Meals</th>
                      <th className="px-6 py-4 text-center">Score</th>
                      <th className="px-6 py-4">Status</th>
                      <th className="px-6 py-4">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y dark:divide-slate-800">
                    {filteredLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                        <td className="px-6 py-4">
                          <span className="text-xs font-mono text-slate-400">{log.id}</span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-col">
                            <span className="text-sm font-bold text-slate-900 dark:text-white">{log.provider}</span>
                            <span className="text-[10px] text-slate-500">→ {log.taker}</span>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-sm font-medium text-slate-600 dark:text-slate-300">
                          {log.meals}
                        </td>
                        <td className="px-6 py-4 text-center">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                            log.score > 90 ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-700'
                          }`}>
                            {log.score}%
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`text-[10px] font-bold uppercase ${
                            log.status === 'completed' ? 'text-emerald-500' : 
                            log.status === 'assigned' ? 'text-blue-500' : 'text-slate-400'
                          }`}>
                            {log.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-xs text-slate-400">
                          {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              
              <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t dark:border-slate-800 text-center">
                <button className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline">
                  View full history (Showing last 50 logs)
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
