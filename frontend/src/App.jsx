import React from 'react';
import { BrowserRouter, Routes, Route, Link, useNavigate } from 'react-router-dom';
import { LogIn, UserPlus, Utensils, Heart, ShieldCheck, Home, LogOut, User as UserIcon } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NotificationProvider, useNotifications } from './context/NotificationContext';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ProviderDashboard from './pages/ProviderDashboard';
import TakerDashboard from './pages/TakerDashboard';
import AdminDashboard from './pages/AdminDashboard';
import HomePage from './pages/HomePage';
import NotificationBell from './components/NotificationBell';
import ToastContainer from './components/ToastContainer';

const Navbar = () => {
  const { user, logout, isAuthenticated } = useAuth();
  
  return (
    <nav className="bg-slate-900 text-white p-4 sticky top-0 z-50">
      <div className="container mx-auto flex justify-between items-center">
        <Link to="/" className="flex items-center gap-2 text-xl font-bold text-emerald-400">
          <Utensils className="w-6 h-6" />
          <span>Fair-Food</span>
        </Link>
        <div className="hidden md:flex gap-6">
          <Link to="/" className="flex items-center gap-1 hover:text-emerald-400 transition-colors">
            <Home className="w-4 h-4" /> Home
          </Link>
          {(!isAuthenticated || user?.role === 'provider') && (
            <Link to="/provider" className="flex items-center gap-1 hover:text-emerald-400 transition-colors">
              <Utensils className="w-4 h-4" /> Provider
            </Link>
          )}
          {(!isAuthenticated || user?.role === 'taker') && (
            <Link to="/taker" className="flex items-center gap-1 hover:text-emerald-400 transition-colors">
              <Heart className="w-4 h-4" /> Taker
            </Link>
          )}
          {user?.role === 'admin' && (
            <Link to="/admin" className="flex items-center gap-1 hover:text-emerald-400 transition-colors">
              <ShieldCheck className="w-4 h-4" /> Admin
            </Link>
          )}
        </div>
        <div className="flex gap-4 items-center">
          {isAuthenticated ? (
            <div className="flex items-center gap-4">
              <NotificationBell />
              <div className="hidden sm:flex flex-col items-end text-xs">
                <span className="font-bold text-emerald-400 uppercase">{user.role}</span>
                <span className="text-slate-400">{user.full_name}</span>
              </div>
              <div className="p-2 bg-slate-800 rounded-full">
                <UserIcon className="w-5 h-5 text-emerald-400" />
              </div>
              <button 
                onClick={logout}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 transition-all text-sm"
              >
                <LogOut className="w-4 h-4" /> Logout
              </button>
            </div>
          ) : (
            <>
              <Link to="/login" className="flex items-center gap-1 px-4 py-2 rounded-lg border border-emerald-400 text-emerald-400 hover:bg-emerald-400 hover:text-slate-900 transition-all">
                <LogIn className="w-4 h-4" /> Login
              </Link>
              <Link to="/register" className="hidden sm:flex items-center gap-1 px-4 py-2 rounded-lg bg-emerald-500 text-slate-900 hover:bg-emerald-400 transition-all font-medium">
                <UserPlus className="w-4 h-4" /> Register
              </Link>
            </>
          )}
        </div>
      </div>
    </nav>
  );
};

const Placeholder = ({ title, description, icon: Icon }) => (
  <div className="min-h-[80vh] flex flex-col items-center justify-center p-8 text-center bg-slate-50 dark:bg-slate-950">
    <div className="p-6 rounded-full bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 mb-6">
      <Icon className="w-16 h-16" />
    </div>
    <h1 className="text-4xl font-bold mb-4 text-slate-900 dark:text-white">{title}</h1>
    <p className="text-xl text-slate-600 dark:text-slate-400 max-w-2xl">{description}</p>
  </div>
);

const AppRoutes = () => {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/provider" element={<ProviderDashboard />} />
      <Route path="/taker" element={<TakerDashboard />} />
      <Route path="/admin" element={<AdminDashboard />} />
    </Routes>
  );
};

const App = () => {
  return (
    <AuthProvider>
      <NotificationProvider>
        <BrowserRouter>
          <div className="min-h-screen bg-white dark:bg-slate-950 font-sans">
            <Navbar />
            <main>
              <AppRoutes />
            </main>
            <footer className="bg-slate-900 text-slate-400 py-8 border-t border-slate-800 text-center">
              <div className="container mx-auto">
                <p>&copy; 2026 Fair-Food Redistribution Platform. No food wasted, no hunger left.</p>
              </div>
            </footer>
            <ToastContainer />
          </div>
        </BrowserRouter>
      </NotificationProvider>
    </AuthProvider>
  );
};

export default App;
