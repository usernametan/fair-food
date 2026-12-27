/**
 * Error handling utilities for Fair-Food frontend API integrations.
 * Provides consistent parsing for FastAPI/Pydantic errors and status-based logic.
 */

/**
 * Extracts a readable error message from a FastAPI response body.
 * @param {Object} error - Error object or raw parsed JSON from the API.
 * @returns {string} - Human-readable error message.
 */
export const parseApiError = (error) => {
  if (!error) return 'An unexpected error occurred.';

  // Handle Pydantic validation error array (FastAPI default format)
  if (Array.isArray(error.detail)) {
    return error.detail.map((err) => `${err.loc[err.loc.length - 1]}: ${err.msg}`).join(', ');
  }

  // Handle string detail (FastAPI custom errors)
  if (typeof error.detail === 'string') {
    return error.detail;
  }

  // Handle standard error message field
  if (typeof error.message === 'string') {
    return error.message;
  }

  return 'An unexpected server error occurred.';
};

/**
 * Returns true if the HTTP status indicates an authentication issue.
 * @param {number} status - HTTP status code.
 */
export const isAuthError = (status) => status === 401 || status === 403;

/**
 * Returns true if the error is worth a retry (timeouts, rate limits, server errors).
 * @param {number|null} status - HTTP status code or null for network failures.
 */
export const isRetryableError = (status) => {
  if (!status) return true; // Network failure
  return status === 408 || status === 429 || (status >= 500 && status <= 599);
};
