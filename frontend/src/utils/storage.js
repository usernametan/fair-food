/**
 * Safe localStorage wrapper for tokens, user profiles, and preferences.
 * Includes robust try/catch error handling for private browsing or SSR environments.
 */

const TOKEN_KEY = 'ff_token';
const REFRESH_TOKEN_KEY = 'ff_refresh_token';
const USER_KEY = 'ff_user';
const PREFS_KEY = 'ff_preferences';

export const getStoredToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch (err) {
    console.error('Failed to read token from localStorage', err);
    return null;
  }
};

export const setStoredToken = (token, refreshToken = null) => {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    if (refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  } catch (err) {
    console.error('Failed to save token to localStorage', err);
  }
};

export const clearAuthStorage = () => {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch (err) {
    console.error('Failed to clear auth storage', err);
  }
};

export const getStoredUser = () => {
  try {
    const item = localStorage.getItem(USER_KEY);
    return item ? JSON.parse(item) : null;
  } catch (err) {
    console.error('Failed to parse stored user from localStorage', err);
    return null;
  }
};

export const setStoredUser = (user) => {
  try {
    if (user) {
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(USER_KEY);
    }
  } catch (err) {
    console.error('Failed to save user to localStorage', err);
  }
};

export const getUserPreferences = () => {
  try {
    const item = localStorage.getItem(PREFS_KEY);
    return item ? JSON.parse(item) : { dietaryFilter: 'all', serviceRadiusKm: 20 };
  } catch (err) {
    console.error('Failed to read user preferences', err);
    return { dietaryFilter: 'all', serviceRadiusKm: 20 };
  }
};

export const setUserPreferences = (prefs) => {
  try {
    const current = getUserPreferences();
    const updated = { ...current, ...prefs };
    localStorage.setItem(PREFS_KEY, JSON.stringify(updated));
  } catch (err) {
    console.error('Failed to save user preferences', err);
  }
};
