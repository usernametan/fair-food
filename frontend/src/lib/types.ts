export type UserRole = "provider" | "taker" | "admin";

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  provider_profile: {
    id: number;
    organization_name: string;
    provider_type: string;
    address: string;
    latitude: number;
    longitude: number;
    completed_donations: number;
    total_meals_donated: number;
    quality_score: number;
    rating_count: number;
    is_verified?: boolean;
  } | null;
  taker_profile: {
    id: number;
    organization_name: string;
    taker_type: string;
    address: string;
    latitude: number;
    longitude: number;
    max_capacity_meals: number;
    service_radius_km: number;
    accepts_veg: boolean;
    accepts_non_veg: boolean;
    completed_pickups: number;
    reliability_score: number;
  } | null;
}
