import React from 'react';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { Layout, LogIn, UserPlus, Utensils, Heart, ShieldCheck, Home } from 'lucide-react';

const Navbar = () => (
  <nav className="bg-slate-900 text-white p-4 sticky top-0 z-50">
    <div className="container mx-auto flex justify-between items-center">
      <Link to="/" className="flex items-center gap-2 text-xl font-bold text-emerald-400">
        <Utensils className="w-6 h-6" />
        <span>Fair-Food</span>
      </Link>
      <div className="flex gap-6">
        <Link to="/" className="flex items-center gap-1 hover:text-emerald-400 transition-colors">
          <Home className="w-4 h-4" /> Home
        </Link>
        <Link to="/provider" className="flex items-center gap-1 hover:text-emerald-400 transition-colors">
          <Utensils className="w-4 h-4" /> Provider
        </Link>
        <Link to="/taker" className="flex items-center gap-1 hover:text-emerald-400 transition-colors">
          <Heart className="w-4 h-4" /> Taker
        </Link>
        <Link to="/admin" className="flex items-center gap-1 hover:text-emerald-400 transition-colors">
          <ShieldCheck className="w-4 h-4" /> Admin
        </Link>
      </div>
      <div className="flex gap-4">
        <Link to="/login" className="flex items-center gap-1 px-4 py-2 rounded-lg border border-emerald-400 text-emerald-400 hover:bg-emerald-400 hover:text-slate-900 transition-all">
          <LogIn className="w-4 h-4" /> Login
        </Link>
        <Link to="/register" className="flex items-center gap-1 px-4 py-2 rounded-lg bg-emerald-500 text-slate-900 hover:bg-emerald-400 transition-all font-medium">
          <UserPlus className="w-4 h-4" /> Register
        </Link>
      </div>
    </div>
  </nav>
);

const Placeholder = ({ title, description, icon: Icon }) => (
  <div className="min-h-[80vh] flex flex-col items-center justify-center p-8 text-center bg-slate-50 dark:bg-slate-950">
    <div className="p-6 rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 mb-6">
      <Icon className="w-16 h-16" />
    </div>
    <h1 className="text-4xl font-bold mb-4 text-slate-900 dark:text-white">{title}</h1>
    <p className="text-xl text-slate-600 dark:text-slate-400 max-w-2xl">{description}</p>
  </div>
);

const App = () => {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-white dark:bg-slate-950 font-sans">
        <Navbar />
        <main>
          <Routes>
            <Route path="/" element={<Placeholder title="Welcome to Fair-Food" description="Connecting surplus food providers with local NGOs and shelters through intelligent optimization." icon={Home} />} />
            <Route path="/login" element={<Placeholder title="Login" description="Access your Fair-Food account." icon={LogIn} />} />
            <Route path="/register" element={<Placeholder title="Create Account" description="Join the Fair-Food redistribution network." icon={UserPlus} />} />
            <Route path="/provider" element={<Placeholder title="Provider Dashboard" description="Manage your surplus food batches and monitor allocations." icon={Utensils} />} />
            <Route path="/taker" element={<Placeholder title="Taker Dashboard" description="View available food batches and submit requests." icon={Heart} />} />
            <Route path="/admin" element={<Placeholder title="System Administration" description="Monitor platform metrics and manage verified users." icon={ShieldCheck} />} />
          </Routes>
        </main>
        <footer className="bg-slate-900 text-slate-400 py-8 border-t border-slate-800 text-center">
          <div className="container mx-auto">
            <p>&copy; 2026 Fair-Food Redistribution Platform. No food wasted, no hunger left.</p>
          </div>
        </footer>
      </div>
    </BrowserRouter>
  );
};

export default App;
