/**
 * Validation utilities for the Fair-Food platform.
 * Returns { valid: boolean, error: string | null } for consistent error handling.
 */

/**
 * Validates a surplus food batch payload.
 * @param {Object} batch - The batch data from the form.
 */
export const validateBatchPayload = (batch) => {
  if (!batch.title || batch.title.trim().length < 5) {
    return { valid: false, error: 'Title must be at least 5 characters long' };
  }
  if (isNaN(batch.quantity_meals) || batch.quantity_meals <= 0) {
    return { valid: false, error: 'Meal count must be greater than zero' };
  }
  const validDietary = ['veg', 'non_veg', 'vegan', 'mixed'];
  if (!validDietary.includes(batch.dietary_type)) {
    return { valid: false, error: 'Please select a valid dietary type' };
  }
  const expiry = parseInt(batch.expiry_hours);
  if (isNaN(expiry) || expiry < 1 || expiry > 48) {
    return { valid: false, error: 'Expiry must be between 1 and 48 hours' };
  }
  return { valid: true, error: null };
};

/**
 * Validates a 6-digit numeric pickup OTP.
 * Note: Some flows use 4-digit, but requirement specifies 6-digit for this utility.
 * @param {string} otp - The OTP string.
 */
export const validatePickupOtp = (otp) => {
  const otpRegex = /^\d{6}$/;
  if (!otpRegex.test(otp)) {
    return { valid: false, error: 'OTP must be a 6-digit numeric code' };
  }
  return { valid: true, error: null };
};

/**
 * Validates NGO service radius and meal capacity bounds.
 * @param {number} km - Service radius in kilometers.
 * @param {number} maxCapacity - Maximum meal capacity.
 */
export const validateServiceRadius = (km, maxCapacity) => {
  if (isNaN(km) || km <= 0 || km > 200) {
    return { valid: false, error: 'Service radius must be between 0.1 and 200 km' };
  }
  if (isNaN(maxCapacity) || maxCapacity <= 0 || maxCapacity > 100000) {
    return { valid: false, error: 'Meal capacity must be between 1 and 100,000' };
  }
  return { valid: true, error: null };
};

/**
 * Validates a 10-digit Indian phone format.
 * @param {string} phone - The phone number string.
 */
export const validatePhone = (phone) => {
  const cleaned = phone.replace(/\D/g, '');
  const phoneRegex = /^[6-9]\d{9}$/;
  if (!phoneRegex.test(cleaned)) {
    return { valid: false, error: 'Please enter a valid 10-digit Indian phone number' };
  }
  return { valid: true, error: null };
};
