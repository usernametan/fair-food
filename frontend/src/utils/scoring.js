/**
 * Scoring and prioritization utilities for Fair-Food surplus batches and fairness equity.
 */

/**
 * Maps urgency level string to a numeric weight for sorting and prioritization.
 * @param {string} urgency - 'immediate' | 'soon' | 'flexible'
 * @returns {number} - 3 for immediate, 2 for soon, 1 for flexible.
 */
export const getUrgencyWeight = (urgency) => {
  switch (urgency?.toLowerCase()) {
    case 'immediate':
      return 3;
    case 'soon':
      return 2;
    case 'flexible':
    default:
      return 1;
  }
};

/**
 * Maps a 0-100 fairness score to a display tier with label and color theme.
 * @param {number} score - Fairness equity score (0-100).
 * @returns {Object} - { label, color }
 */
export const getFairnessTier = (score) => {
  const s = parseFloat(score) || 0;
  if (s >= 85) {
    return { label: 'High Priority', color: 'text-emerald-500 bg-emerald-100 dark:bg-emerald-900/30' };
  }
  if (s >= 70) {
    return { label: 'Balanced', color: 'text-blue-500 bg-blue-100 dark:bg-blue-900/30' };
  }
  return { label: 'Standard', color: 'text-slate-500 bg-slate-100 dark:bg-slate-800' };
};

/**
 * Sorts an array of batches by urgency weight descending, then by earliest expiry first.
 * @param {Array} batches - Array of batch objects.
 * @returns {Array} - New sorted array.
 */
export const sortBatchesByPriority = (batches) => {
  if (!Array.isArray(batches)) return [];
  return [...batches].sort((a, b) => {
    const weightA = getUrgencyWeight(a.urgency_level || a.urgency);
    const weightB = getUrgencyWeight(b.urgency_level || b.urgency);

    if (weightA !== weightB) {
      return weightB - weightA; // Higher urgency first
    }

    const expiryA = new Date(a.expires_at || Date.now()).getTime();
    const expiryB = new Date(b.expires_at || Date.now()).getTime();
    return expiryA - expiryB; // Earliest expiry first
  });
};
