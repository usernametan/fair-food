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
    contact_phone: string;
    address: string;
    latitude: number;
    longitude: number;
    completed_donations: number;
    total_meals_donated: number;
  } | null;
  taker_profile: {
    id: number;
    organization_name: string;
    taker_type: string;
    contact_phone: string;
    address: string;
    latitude: number;
    longitude: number;
    service_radius_km: number;
    typical_beneficiaries: number;
    max_capacity_meals: number;
    accepted_categories: string[];
    accepts_veg: boolean;
    accepts_non_veg: boolean;
    completed_pickups: number;
    is_verified: boolean;
  } | null;
}
