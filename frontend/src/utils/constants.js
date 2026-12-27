/**
 * Frozen domain constants for the Fair-Food platform.
 * Ensures strict consistency across forms, API clients, and UI components.
 */

export const USER_ROLES = Object.freeze({
  PROVIDER: 'provider',
  TAKER: 'taker',
  ADMIN: 'admin',
});

export const PROVIDER_TYPES = Object.freeze({
  RESTAURANT: 'restaurant',
  HOTEL: 'hotel',
  CANTEEN: 'canteen',
  CATERER: 'caterer',
});

export const TAKER_TYPES = Object.freeze({
  NGO: 'ngo',
  COMMUNITY_KITCHEN: 'community_kitchen',
  SHELTER: 'shelter',
});

export const DIETARY_TYPES = Object.freeze({
  VEG: 'veg',
  NON_VEG: 'non_veg',
  MIXED: 'mixed',
});

export const URGENCY_LEVELS = Object.freeze({
  IMMEDIATE: 'immediate',
  SOON: 'soon',
  FLEXIBLE: 'flexible',
});

export const API_CONFIG = Object.freeze({
  BASE_URL: (import.meta.env && import.meta.env.VITE_API_URL) || '/api/v1',
  TIMEOUT_MS: 15000,
});
