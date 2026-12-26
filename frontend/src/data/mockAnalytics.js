export const MOCK_ANALYTICS = {
  total_meals_rescued: 14580,
  food_waste_prevented_kg: 7290,
  co2_saved_kg: 18225,
  fairness_equity_score: 92,
  gini_coefficient: 0.18,
  avg_pickup_time_mins: 42,
  active_providers: 124,
  active_takers: 48,
  ngo_distribution: [
    { name: 'Helping Hands NGO', received: 1200, capacity: 1500, equity_ratio: 0.8 },
    { name: 'Community Kitchen South', received: 850, capacity: 1000, equity_ratio: 0.85 },
    { name: 'Shelter Hope', received: 980, capacity: 1000, equity_ratio: 0.98 },
    { name: 'City Food Bank', received: 2100, capacity: 2500, equity_ratio: 0.84 },
    { name: 'Grace Kitchens', received: 450, capacity: 500, equity_ratio: 0.9 }
  ],
  audit_logs: [
    { id: 'AL-1092', batch_id: 'B-882', provider: 'Urban Spices', taker: 'Helping Hands', meals: 50, score: 94, status: 'completed', timestamp: new Date(Date.now() - 3600000).toISOString() },
    { id: 'AL-1091', batch_id: 'B-881', provider: 'Grand Hyatt', taker: 'Shelter Hope', meals: 120, score: 98, status: 'completed', timestamp: new Date(Date.now() - 7200000).toISOString() },
    { id: 'AL-1090', batch_id: 'B-880', provider: 'Canteen A1', taker: 'City Food Bank', meals: 30, score: 82, status: 'expired', timestamp: new Date(Date.now() - 10800000).toISOString() },
    { id: 'AL-1089', batch_id: 'B-879', provider: 'Bistro 55', taker: 'Grace Kitchens', meals: 45, score: 89, status: 'completed', timestamp: new Date(Date.now() - 14400000).toISOString() },
    { id: 'AL-1088', batch_id: 'B-878', provider: 'The Bakery', taker: 'Community Kitchen', meals: 15, score: 91, status: 'assigned', timestamp: new Date(Date.now() - 18000000).toISOString() }
  ]
};
