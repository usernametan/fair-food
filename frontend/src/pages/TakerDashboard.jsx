import React, { useState, useEffect } from 'react';
import { 
  Search, Filter, Heart, Package, 
  CheckCircle, Zap, ShieldCheck, MapPin, 
  AlertCircle, ChevronRight, Info
} from 'lucide-react';
import { takerApi } from '../api/client';
import { MOCK_BATCHES } from '../data/mockBatches';
import AllocationCard from '../components/AllocationCard';

const StatCard = ({ title, value, icon: Icon, color, subValue }) => (
  <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
    <div className="flex items-center justify-between">
      <div>
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{title}</p>
        <h3 className="text-2xl font-bold mt-1 text-slate-900 dark:text-white">{value}</h3>
        {subValue && <p className="text-xs text-slate-400 mt-1">{subValue}</p>}
      </div>
      <div className={`p-3 rounded-xl bg-${color}-100 dark:bg-${color}-900/20 text-${color}-600 dark:text-${color}-400`}>
        <Icon className="w-6 h-6" />
      </div>
    </div>
  </div>
);

const TakerDashboard = () => {
  const [allocations, setAllocations] = useState([]);
  const [filter, setFilter] = useState('available');
  const [dietaryFilter, setDietaryFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Load mock data with extended fields for taker
    const takerData = MOCK_BATCHES.map(b => ({
      ...b,
      provider_name: 'Urban Spices Restaurant',
      distance_km: (Math.random() * 5 + 0.5).toFixed(1),
      priority_score: Math.floor(Math.random() * 30) + 70,
      handover_otp: b.status === 'assigned' ? '4821' : null
    }));
    setAllocations(takerData);
    setIsLoading(false);
  }, []);

  const handleAction = async (id, action) => {
    try {
      if (action === 'request') {
        await takerApi.requestBatch(id);
        setAllocations(prev => prev.map(a => 
          a.id === id ? { ...a, status: 'assigned', handover_otp: '1234' } : a
        ));
      } else if (action === 'decline') {
        await takerApi.declineAllocation(id);
        setAllocations(prev => prev.map(a => 
          a.id === id ? { ...a, status: 'open', handover_otp: null } : a
        ));
      }
    } catch (err) {
      // Mock UI update anyway
      if (action === 'request') {
        setAllocations(prev => prev.map(a => 
          a.id === id ? { ...a, status: 'assigned', handover_otp: '5678' } : a
        ));
      } else {
        setAllocations(prev => prev.map(a => 
          a.id === id ? { ...a, status: 'open', handover_otp: null } : a
        ));
      }
    }
  };

  const filteredData = allocations.filter(a => {
    const matchesFilter = 
      filter === 'all' || 
      (filter === 'available' && a.status === 'open') ||
      (filter === 'my_claims' && a.status === 'assigned') ||
      (filter === 'completed' && a.status === 'picked_up');
    
    const matchesDietary = dietaryFilter === 'all' || a.dietary_type === dietaryFilter;
    const matchesSearch = a.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
                         a.provider_name.toLowerCase().includes(searchQuery.toLowerCase());
    
    return matchesFilter && matchesDietary && matchesSearch;
  });

  const stats = {
    receivedToday: allocations.filter(a => a.status === 'picked_up').reduce((sum, a) => sum + a.quantity_meals, 0),
    activeClaims: allocations.filter(a => a.status === 'assigned').length,
    priorityScore: 88,
    pending: allocations.filter(a => a.status === 'open' && a.priority_score > 80).length
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 pb-20">
      {/* Header Section */}
      <div className="bg-white dark:bg-slate-900 border-b dark:border-slate-800 py-8 px-4">
        <div className="container mx-auto">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <h1 className="text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-3">
                NGO Dashboard <span className="text-sm font-normal px-2 py-1 bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 rounded-lg">Verified Taker</span>
              </h1>
              <p className="text-slate-500 dark:text-slate-400 mt-1">Claim surplus food and manage distribution to beneficiaries.</p>
            </div>
            <div className="flex items-center gap-3 bg-emerald-50 dark:bg-emerald-900/20 p-4 rounded-2xl border border-emerald-100 dark:border-emerald-800">
              <Zap className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
              <div>
                <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 uppercase">Fairness Rank</p>
                <p className="text-lg font-black text-emerald-900 dark:text-white">Top 15%</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-8">
            <StatCard title="Meals Received Today" value={stats.receivedToday} icon={Heart} color="rose" subValue="+12% from yesterday" />
            <StatCard title="Active Claims" value={stats.activeClaims} icon={Package} color="blue" subValue="Ready for pickup" />
            <StatCard title="Avg. Priority Score" value={`${stats.priorityScore}%`} icon={Zap} color="emerald" subValue="Based on need & proximity" />
            <StatCard title="High-Match Available" value={stats.pending} icon={AlertCircle} color="amber" subValue="Recommended for you" />
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 mt-8">
        {/* Controls */}
        <div className="flex flex-col lg:flex-row gap-6 mb-8">
          <div className="flex-1 relative">
            <Search className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input 
              type="text" 
              placeholder="Search by food or provider name..."
              className="w-full pl-12 pr-4 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap gap-4">
            <div className="flex items-center gap-2 p-1.5 bg-slate-200 dark:bg-slate-800 rounded-2xl w-fit">
              {['available', 'my_claims', 'completed', 'all'].map(f => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`px-4 py-2 rounded-xl text-sm font-bold capitalize transition-all ${
                    filter === f 
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm' 
                      : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                  }`}
                >
                  {f.replace('_', ' ')}
                </button>
              ))}
            </div>

            <select 
              className="px-4 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl outline-none focus:ring-2 focus:ring-emerald-500 text-sm font-bold text-slate-700 dark:text-slate-300 shadow-sm"
              value={dietaryFilter}
              onChange={(e) => setDietaryFilter(e.target.value)}
            >
              <option value="all">All Dietary Types</option>
              <option value="veg">Pure Veg</option>
              <option value="vegan">Vegan</option>
              <option value="non_veg">Non-Veg</option>
            </select>
          </div>
        </div>

        {/* List */}
        {filteredData.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredData.map(allocation => (
              <AllocationCard 
                key={allocation.id} 
                allocation={allocation} 
                onAction={handleAction} 
              />
            ))}
          </div>
        ) : (
          <div className="text-center py-20 bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-slate-300 dark:border-slate-800">
            <div className="inline-flex p-4 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 mb-4">
              <Package className="w-12 h-12" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white">No food batches found</h3>
            <p className="text-slate-500 dark:text-slate-400 max-w-sm mx-auto mt-2">
              There are no available batches matching your current filters. Check back soon!
            </p>
          </div>
        )}
      </div>

      {/* Info Sidebar Helper (Simplified for now) */}
      <div className="container mx-auto px-4 mt-12 bg-emerald-600 rounded-3xl p-8 text-white relative overflow-hidden shadow-xl shadow-emerald-200 dark:shadow-none">
        <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="max-w-xl">
            <h2 className="text-2xl font-bold mb-2 flex items-center gap-2">
              <ShieldCheck className="w-7 h-7" /> Fast-Track Allocation
            </h2>
            <p className="text-emerald-50 opacity-90">
              Our CP-SAT engine prioritizes your NGO based on your history of successful pickups and location proximity. Keep your status "Active" to receive more high-priority matches.
            </p>
          </div>
          <button className="px-6 py-3 bg-white text-emerald-600 rounded-xl font-bold hover:bg-emerald-50 transition-all flex items-center gap-2 whitespace-nowrap">
            View My Score Details <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <div className="absolute top-0 right-0 -mr-12 -mt-12 opacity-10">
          <Zap className="w-64 h-64" />
        </div>
      </div>
    </div>
  );
};

export default TakerDashboard;
