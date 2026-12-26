/**
 * Utility formatters for the Fair-Food platform.
 * Provides consistent formatting for time, distance, impact metrics, and statuses.
 */

/**
 * Formats an ISO date string into a human-readable countdown.
 * @param {string} isoExpiry - ISO 8601 date string.
 * @returns {string} - "Xh Ym left" or "Expired".
 */
export const formatTimeRemaining = (isoExpiry) => {
  const timeLeft = new Date(isoExpiry) - new Date();
  if (timeLeft <= 0) return 'Expired';

  const hours = Math.floor(timeLeft / 3600000);
  const minutes = Math.floor((timeLeft % 3600000) / 60000);

  if (hours > 0) {
    return `${hours}h ${minutes}m left`;
  }
  return `${minutes}m left`;
};

/**
 * Calculates environmental and social impact based on meal count.
 * Estimates: 1 meal ≈ 0.5kg food, 1kg food waste ≈ 2.5kg CO2e.
 * @param {number} meals - Total number of meals.
 * @returns {Object} - { weightKg, co2Kg }.
 */
export const calculateImpactMetrics = (meals) => {
  const weightKg = meals * 0.5;
  const co2Kg = weightKg * 2.5;
  return {
    weightKg: weightKg.toLocaleString(undefined, { maximumFractionDigits: 1 }),
    co2Kg: co2Kg.toLocaleString(undefined, { maximumFractionDigits: 1 }),
  };
};

/**
 * Formats distance in kilometers for clean UI display.
 * @param {number|string} km - Distance value.
 * @returns {string} - Formatted distance string.
 */
export const formatDistanceKm = (km) => {
  const dist = parseFloat(km);
  if (isNaN(dist)) return 'Unknown';
  if (dist < 1) return '< 1 km';
  return `${dist.toFixed(1)} km`;
};

/**
 * Converts snake_case status strings to Title Case.
 * @param {string} status - e.g., "partially_allocated".
 * @returns {string} - e.g., "Partially Allocated".
 */
export const formatStatusLabel = (status) => {
  if (!status) return '';
  return status
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};
