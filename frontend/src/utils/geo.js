/**
 * Geospatial utility functions for calculating distances, service radiuses, 
 * and estimated travel times between food providers and takers.
 */

/**
 * Calculates the Haversine distance between two latitude/longitude points in kilometers.
 * @param {number} lat1 - Latitude of point 1.
 * @param {number} lon1 - Longitude of point 1.
 * @param {number} lat2 - Latitude of point 2.
 * @param {number} lon2 - Longitude of point 2.
 * @returns {number} - Distance in kilometers rounded to 1 decimal place.
 */
export const calculateDistanceKm = (lat1, lon1, lat2, lon2) => {
  const toRad = (value) => (value * Math.PI) / 180;
  const R = 6371; // Earth radius in km

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = R * c;

  return Math.round(distance * 10) / 10;
};

/**
 * Checks if a provider is within an NGO's service radius.
 * @param {Object} providerCoords - { latitude, longitude }
 * @param {Object} takerCoords - { latitude, longitude }
 * @param {number} radiusKm - NGO maximum service radius in km.
 * @returns {boolean}
 */
export const isWithinServiceRadius = (providerCoords, takerCoords, radiusKm) => {
  if (!providerCoords || !takerCoords) return false;
  const distance = calculateDistanceKm(
    providerCoords.latitude,
    providerCoords.longitude,
    takerCoords.latitude,
    takerCoords.longitude
  );
  return distance <= radiusKm;
};

/**
 * Estimates travel time in minutes based on distance and average speed.
 * @param {number} distanceKm - Distance in kilometers.
 * @param {number} [avgSpeedKmh=25] - Average city speed in km/h.
 * @returns {number} - Estimated travel time in minutes (minimum 5 mins).
 */
export const estimatePickupMinutes = (distanceKm, avgSpeedKmh = 25) => {
  if (isNaN(distanceKm) || distanceKm <= 0) return 5;
  const hours = distanceKm / avgSpeedKmh;
  const minutes = Math.round(hours * 60);
  return Math.max(5, minutes);
};
