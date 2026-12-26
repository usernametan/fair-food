export const MOCK_BATCHES = [
  {
    id: 'b1',
    title: 'Veg Biryani & Salan',
    food_category: 'cooked_meal',
    quantity_meals: 45,
    dietary_type: 'veg',
    prepared_at: new Date(Date.now() - 2 * 3600000).toISOString(),
    expires_at: new Date(Date.now() + 4 * 3600000).toISOString(),
    pickup_window_end: new Date(Date.now() + 3 * 3600000).toISOString(),
    status: 'open',
    assigned_taker_name: null,
    handover_otp: null,
    notes: 'Freshly packed in 5kg containers.'
  },
  {
    id: 'b2',
    title: 'Assorted Bakery Packs',
    food_category: 'bakery',
    quantity_meals: 20,
    dietary_type: 'veg',
    prepared_at: new Date(Date.now() - 12 * 3600000).toISOString(),
    expires_at: new Date(Date.now() + 24 * 3600000).toISOString(),
    pickup_window_end: new Date(Date.now() + 6 * 3600000).toISOString(),
    status: 'assigned',
    assigned_taker_name: 'Helping Hands NGO',
    handover_otp: '4821',
    notes: 'Includes bread rolls and muffins.'
  },
  {
    id: 'b3',
    title: 'Dal Tadka & Steamed Rice',
    food_category: 'cooked_meal',
    quantity_meals: 60,
    dietary_type: 'veg',
    prepared_at: new Date(Date.now() - 1 * 3600000).toISOString(),
    expires_at: new Date(Date.now() + 5 * 3600000).toISOString(),
    pickup_window_end: new Date(Date.now() + 4 * 3600000).toISOString(),
    status: 'picked_up',
    assigned_taker_name: 'Community Kitchen South',
    handover_otp: '9902',
    notes: 'Medium spicy.'
  },
  {
    id: 'b4',
    title: 'Fresh Fruit Crates',
    food_category: 'produce',
    quantity_meals: 15,
    dietary_type: 'vegan',
    prepared_at: new Date(Date.now() - 24 * 3600000).toISOString(),
    expires_at: new Date(Date.now() + 48 * 3600000).toISOString(),
    pickup_window_end: new Date(Date.now() + 12 * 3600000).toISOString(),
    status: 'open',
    assigned_taker_name: null,
    handover_otp: null,
    notes: 'Bananas and apples.'
  }
];
