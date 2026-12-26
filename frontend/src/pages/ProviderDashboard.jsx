import React, { useState, useEffect } from 'react';
import { 
  Plus, Package, CheckCircle, Clock, MapPin, 
  ChevronRight, AlertTriangle, ShieldCheck, Filter, Search 
} from 'lucide-react';
import { providerApi } from '../api/client';
import { MOCK_BATCHES } from '../data/mockBatches';
import BatchFormModal from '../components/BatchFormModal';

const StatCard = ({ title, value, icon: Icon, color }) => (
  <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
    <div className="flex items-center justify-between">
      <div>
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{title}</p>
        <h3 className="text-2xl font-bold mt-1 text-slate-900 dark:text-white">{value}</h3>
      </div>
      <div className={`p-3 rounded-xl bg-${color}-100 dark:bg-${color}-900/20 text-${color}-600 dark:text-${color}-400`}>
        <Icon className="w-6 h-6" />
      </div>
    </div>
  </div>
);

const BatchCard = ({ batch, onVerifyOtp }) => {
  const [otp, setOtp] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);

  const timeLeft = new Date(batch.expires_at) - new Date();
  const hoursLeft = Math.max(0, Math.floor(timeLeft / 3600000));
  const minsLeft = Math.max(0, Math.floor((timeLeft % 3600000) / 60000));

  const getStatusColor = (status) => {
    switch (status) {
      case 'open': return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400';
      case 'assigned': return 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400';
      case 'picked_up': return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400';
      case 'expired': return 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400';
      default: return 'bg-slate-100 text-slate-600';
    }
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden hover:shadow-md transition-shadow">
      <div className="p-5">
        <div className="flex justify-between items-start mb-3">
          <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider ${getStatusColor(batch.status)}`}>
            {batch.status.replace('_', ' ')}
          </span>
          <span className="text-xs font-medium text-slate-400">#{batch.id}</span>
        </div>
        
        <h4 className="text-lg font-bold text-slate-900 dark:text-white mb-2">{batch.title}</h4>
        
        <div className="flex flex-wrap gap-3 mb-4">
          <div className="flex items-center gap-1 text-sm text-slate-600 dark:text-slate-400">
            <Package className="w-4 h-4" /> {batch.quantity_meals} Meals
          </div>
          <div className={`text-xs px-2 py-0.5 rounded border uppercase font-bold ${
            batch.dietary_type === 'veg' ? 'border-green-500 text-green-500' : 
            batch.dietary_type === 'non_veg' ? 'border-red-500 text-red-500' : 'border-slate-500 text-slate-500'
          }`}>
            {batch.dietary_type}
          </div>
        </div>

        <div className="space-y-2 border-t dark:border-slate-800 pt-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-500 flex items-center gap-1"><Clock className="w-4 h-4" /> Expires in:</span>
            <span className={`font-bold ${hoursLeft < 1 ? 'text-red-500' : 'text-slate-700 dark:text-slate-300'}`}>
              {hoursLeft}h {minsLeft}m
            </span>
          </div>
          
          {batch.status === 'assigned' && (
            <div className="mt-4 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-xl border border-blue-100 dark:border-blue-800">
              <div className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase mb-2">Assigned to: {batch.assigned_taker_name}</div>
              <div className="flex gap-2">
                <input 
                  type="text" 
                  maxLength="4"
                  placeholder="Enter 4-digit OTP"
                  className="flex-1 px-3 py-2 text-sm rounded-lg border border-blue-200 dark:bg-slate-800 dark:border-blue-800 outline-none focus:ring-2 focus:ring-blue-500"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                />
                <button 
                  onClick={() => onVerifyOtp(batch.id, otp)}
                  disabled={otp.length !== 4}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-500 disabled:opacity-50 transition-all"
                >
                  Verify
                </button>
              </div>
            </div>
          )}

          {batch.status === 'picked_up' && (
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-sm font-medium mt-2">
              <CheckCircle className="w-4 h-4" /> Handed over successfully
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const ProviderDashboard = () => {
  const [batches, setBatches] = useState(MOCK_BATCHES);
  const [filter, setFilter] = useState('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredBatches = batches.filter(b => {
    const matchesFilter = filter === 'all' || b.status === filter;
    const matchesSearch = b.title.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  const handlePostBatch = async (newBatchData) => {
    try {
      const response = await providerApi.createBatch(newBatchData);
      setBatches(prev => [response.user ? { ...newBatchData, id: 'b' + Date.now(), status: 'open' } : response, ...prev]);
    } catch (err) {
      // Fallback update for mock UI
      setBatches(prev => [{ ...newBatchData, id: 'b' + Date.now(), status: 'open' }, ...prev]);
    }
  };

  const handleVerifyOtp = async (batchId, otp) => {
    try {
      await providerApi.verifyPickup(batchId, otp);
      setBatches(prev => prev.map(b => b.id === batchId ? { ...b, status: 'picked_up' } : b));
    } catch (err) {
      // For mock purposes, if OTP is '4821' (from b2), succeed
      if (otp === '4821') {
        setBatches(prev => prev.map(b => b.id === batchId ? { ...b, status: 'picked_up' } : b));
      } else {
        alert('Invalid OTP. Please check with the taker.');
      }
    }
  };

  const stats = {
    active: batches.filter(b => b.status === 'open' || b.status === 'assigned').length,
    totalMeals: batches.reduce((sum, b) => sum + b.quantity_meals, 0),
    rescued: batches.filter(b => b.status === 'picked_up').reduce((sum, b) => sum + b.quantity_meals, 0),
    pending: batches.filter(b => b.status === 'assigned').length
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-20">
      <div className="bg-white dark:bg-slate-900 border-b dark:border-slate-800 py-8 px-4">
        <div className="container mx-auto">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Provider Portal</h1>
              <p className="text-slate-500 dark:text-slate-400 mt-1">Manage your surplus food donations and track pickups.</p>
            </div>
            <button 
              onClick={() => setIsModalOpen(true)}
              className="flex items-center gap-2 px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold shadow-lg shadow-emerald-200 dark:shadow-none transition-all transform hover:scale-105"
            >
              <Plus className="w-5 h-5" /> Post Surplus Food
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-8">
            <StatCard title="Active Batches" value={stats.active} icon={Package} color="blue" />
            <StatCard title="Total Meals Posted" value={stats.totalMeals} icon={Utensils} color="emerald" />
            <StatCard title="Meals Rescued" value={stats.rescued} icon={CheckCircle} color="emerald" />
            <StatCard title="Pending Pickups" value={stats.pending} icon={Clock} color="amber" />
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 mt-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-2 p-1 bg-slate-200 dark:bg-slate-800 rounded-xl w-fit">
            {['all', 'open', 'assigned', 'picked_up'].map(f => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-4 py-2 rounded-lg text-sm font-bold capitalize transition-all ${
                  filter === f 
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm' 
                    : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                }`}
              >
                {f.replace('_', ' ')}
              </button>
            ))}
          </div>
          
          <div className="relative">
            <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input 
              type="text" 
              placeholder="Search batches..."
              className="pl-10 pr-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500 w-full md:w-64"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {filteredBatches.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredBatches.map(batch => (
              <BatchCard key={batch.id} batch={batch} onVerifyOtp={handleVerifyOtp} />
            ))}
          </div>
        ) : (
          <div className="text-center py-20 bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-slate-300 dark:border-slate-800">
            <div className="inline-flex p-4 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 mb-4">
              <Package className="w-12 h-12" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white">No batches found</h3>
            <p className="text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-2">
              Try adjusting your filters or post a new surplus food batch to get started.
            </p>
          </div>
        )}
      </div>

      <BatchFormModal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)} 
        onSubmit={handlePostBatch} 
      />
    </div>
  );
};

export default ProviderDashboard;
