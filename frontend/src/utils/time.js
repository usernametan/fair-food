/**
 * Relative time and duration utilities for the Fair-Food platform.
 * Uses native Intl.RelativeTimeFormat.
 */

const formatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/**
 * Returns localized relative time (e.g., "5 minutes ago").
 * @param {string} isoDate - ISO 8601 date string.
 */
export const formatRelativeTime = (isoDate) => {
  const date = new Date(isoDate);
  const diffInSeconds = (date.getTime() - Date.now()) / 1000;

  const units = [
    { unit: 'year', duration: 31536000 },
    { unit: 'month', duration: 2592000 },
    { unit: 'day', duration: 86400 },
    { unit: 'hour', duration: 3600 },
    { unit: 'minute', duration: 60 },
    { unit: 'second', duration: 1 },
  ];

  for (const { unit, duration } of units) {
    if (Math.abs(diffInSeconds) >= duration || unit === 'second') {
      return formatter.format(Math.round(diffInSeconds / duration), unit);
    }
  }
};

/**
 * Checks if a batch expires within a specific threshold (in minutes).
 */
export const isExpiringSoon = (isoExpiry, thresholdMinutes = 60) => {
  const expiryDate = new Date(isoExpiry);
  const msRemaining = expiryDate.getTime() - Date.now();
  const minutesRemaining = msRemaining / 60000;
  return minutesRemaining > 0 && minutesRemaining <= thresholdMinutes;
};

/**
 * Formats a compact pickup time window (e.g., "10:30 AM – 12:00 PM").
 */
export const formatPickupWindow = (startIso, endIso) => {
  const formatTime = (iso) =>
    new Date(iso).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  return `${formatTime(startIso)} – ${formatTime(endIso)}`;
};
