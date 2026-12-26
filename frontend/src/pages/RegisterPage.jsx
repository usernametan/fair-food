import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { UserPlus, AlertCircle, Loader2, Utensils, Heart } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const RegisterPage = () => {
  const navigate = useNavigate();
  const { register } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    full_name: '',
    role: 'provider',
    organization_name: '',
    contact_phone: '',
    address: '',
    provider_type: 'restaurant',
    taker_type: 'ngo',
    service_radius_km: 20,
    typical_beneficiaries: 50,
    max_capacity_meals: 100,
  });

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : (type === 'number' ? parseFloat(value) : value)
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      await register(formData);
      navigate(formData.role === 'provider' ? '/provider' : '/taker');
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 py-12 px-4">
      <div className="max-w-3xl mx-auto bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="bg-emerald-600 p-8 text-white text-center">
          <UserPlus className="w-12 h-12 mx-auto mb-4" />
          <h1 className="text-3xl font-bold">Join Fair-Food</h1>
          <p className="text-emerald-100 mt-2">Start reducing food waste and helping your community</p>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-8">
          {error && (
            <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-center gap-3">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <p className="text-sm">{error}</p>
            </div>
          )}

          {/* Core Account Info */}
          <section className="space-y-4">
            <h2 className="text-xl font-semibold border-b pb-2 dark:border-slate-800">Account Credentials</h2>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Full Name</label>
                <input name="full_name" required className="w-full p-2 border rounded dark:bg-slate-800" onChange={handleChange} value={formData.full_name} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Email</label>
                <input name="email" type="email" required className="w-full p-2 border rounded dark:bg-slate-800" onChange={handleChange} value={formData.email} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Password</label>
                <input name="password" type="password" required className="w-full p-2 border rounded dark:bg-slate-800" onChange={handleChange} value={formData.password} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">I am a...</label>
                <select name="role" className="w-full p-2 border rounded dark:bg-slate-800" onChange={handleChange} value={formData.role}>
                  <option value="provider">Food Provider (Restaurant, Hotel, etc.)</option>
                  <option value="taker">Food Taker (NGO, Shelter, etc.)</option>
                </select>
              </div>
            </div>
          </section>

          {/* Organization Info */}
          <section className="space-y-4">
            <h2 className="text-xl font-semibold border-b pb-2 dark:border-slate-800">Organization Details</h2>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-sm font-medium mb-1">Organization Name</label>
                <input name="organization_name" required className="w-full p-2 border rounded dark:bg-slate-800" onChange={handleChange} value={formData.organization_name} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Phone Number</label>
                <input name="contact_phone" required className="w-full p-2 border rounded dark:bg-slate-800" onChange={handleChange} value={formData.contact_phone} />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium mb-1">Full Address</label>
                <textarea name="address" required className="w-full p-2 border rounded dark:bg-slate-800" onChange={handleChange} value={formData.address} rows="2" />
              </div>
            </div>
          </section>

          {/* Conditional Fields */}
          {formData.role === 'provider' ? (
            <section className="space-y-4 animate-in fade-in slide-in-from-top-2">
              <h2 className="text-xl font-semibold border-b pb-2 dark:border-slate-800 flex items-center gap-2">
                <Utensils className="w-5 h-5" /> Provider Specifics
              </h2>
              <div>
                <label className="block text-sm font-medium mb-1">Business Type</label>
                <select name="provider_type" className="w-full p-2 border rounded dark:bg-slate-800" onChange={handleChange} value={formData.provider_type}>
                  <option value="restaurant">Restaurant</option>
                  <option value="hotel">Hotel</option>
                  <option value="canteen">Canteen</option>
                  <option value="caterer">Caterer</option>
                </select>
              </div>
            </section>
          ) : (
            <section className="space-y-4 animate-in fade-in slide-in-from-top-2">
              <h2 className="text-xl font-semibold border-b pb-2 dark:border-slate-800 flex items-center gap-2">
                <Heart className="w-5 h-5" /> Taker Specifics
              </h2>
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">NGO Type</label>
                  <select name="taker_type" className="w-full p-2 border rounded dark:bg-slate-800" onChange={handleChange} value={formData.taker_type}>
                    <option value="ngo">NGO</option>
                    <option value="shelter">Shelter</option>
                    <option value="community_kitchen">Community Kitchen</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Service Radius (km)</label>
                  <input name="service_radius_km" type="number" className="w-full p-2 border rounded dark:bg-slate-800" onChange={handleChange} value={formData.service_radius_km} />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Typical Beneficiaries</label>
                  <input name="typical_beneficiaries" type="number" className="w-full p-2 border rounded dark:bg-slate-800" onChange={handleChange} value={formData.typical_beneficiaries} />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Max Daily Meal Capacity</label>
                  <input name="max_capacity_meals" type="number" className="w-full p-2 border rounded dark:bg-slate-800" onChange={handleChange} value={formData.max_capacity_meals} />
                </div>
              </div>
            </section>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-4 px-6 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-lg shadow-lg shadow-emerald-200 dark:shadow-none transition-all flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : 'Register for Fair-Food'}
          </button>
          
          <p className="text-center text-slate-600 dark:text-slate-400">
            Already registered?{' '}
            <Link to="/login" className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline">
              Log in here
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
};

export default RegisterPage;
