import React, { useState } from 'react';
import { X, Loader2, AlertCircle, Clock, Utensils } from 'lucide-react';

const BatchFormModal = ({ isOpen, onClose, onSubmit }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [formData, setFormData] = useState({
    title: '',
    food_category: 'cooked_meal',
    quantity_meals: '',
    dietary_type: 'veg',
    expiry_hours: '4',
    pickup_instructions: '',
    notes: ''
  });

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      await onSubmit({
        ...formData,
        quantity_meals: parseInt(formData.quantity_meals),
        prepared_at: new Date().toISOString(),
        expires_at: new Date(Date.now() + parseInt(formData.expiry_hours) * 3600000).toISOString(),
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to post batch');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-2xl animate-in fade-in zoom-in duration-200">
        <div className="flex items-center justify-between p-6 border-b dark:border-slate-800">
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
            <Utensils className="w-6 h-6" />
            <h2 className="text-xl font-bold">Post Surplus Food</h2>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full transition-colors">
            <X className="w-6 h-6" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-center gap-2 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium mb-1">Batch Title</label>
            <input
              name="title"
              required
              placeholder="e.g. 50 Packs of Veg Pulao"
              className="w-full p-2.5 border rounded-lg dark:bg-slate-800 dark:border-slate-700 focus:ring-2 focus:ring-emerald-500 outline-none"
              onChange={handleChange}
              value={formData.title}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Meal Count</label>
              <input
                name="quantity_meals"
                type="number"
                required
                min="1"
                className="w-full p-2.5 border rounded-lg dark:bg-slate-800 dark:border-slate-700 outline-none"
                onChange={handleChange}
                value={formData.quantity_meals}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Dietary Type</label>
              <select name="dietary_type" className="w-full p-2.5 border rounded-lg dark:bg-slate-800 dark:border-slate-700 outline-none" onChange={handleChange} value={formData.dietary_type}>
                <option value="veg">Veg</option>
                <option value="non_veg">Non-Veg</option>
                <option value="vegan">Vegan</option>
                <option value="mixed">Mixed</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Category</label>
              <select name="food_category" className="w-full p-2.5 border rounded-lg dark:bg-slate-800 dark:border-slate-700 outline-none" onChange={handleChange} value={formData.food_category}>
                <option value="cooked_meal">Cooked Meal</option>
                <option value="bakery">Bakery</option>
                <option value="produce">Fresh Produce</option>
                <option value="packaged">Packaged Food</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Expires In (Hours)</label>
              <select name="expiry_hours" className="w-full p-2.5 border rounded-lg dark:bg-slate-800 dark:border-slate-700 outline-none" onChange={handleChange} value={formData.expiry_hours}>
                <option value="2">2 Hours</option>
                <option value="4">4 Hours</option>
                <option value="8">8 Hours</option>
                <option value="12">12 Hours</option>
                <option value="24">24 Hours</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Pickup Instructions</label>
            <textarea
              name="pickup_instructions"
              required
              rows="2"
              placeholder="e.g. Pickup from side gate, ask for Mr. Sharma"
              className="w-full p-2.5 border rounded-lg dark:bg-slate-800 dark:border-slate-700 outline-none"
              onChange={handleChange}
              value={formData.pickup_instructions}
            />
          </div>

          <div className="pt-4">
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold transition-all flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Confirm Posting'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default BatchFormModal;
