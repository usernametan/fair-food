"""Haversine distance/ETA calculation with optional public OSRM routing and automatic fallback."""

from __future__ import annotations

from dataclasses import dataclass
import logging
import math

import httpx

from config import settings

EARTH_RADIUS_KM = 6371.0
logger = logging.getLogger("fairfood.routing")


@dataclass(frozen=True)
class RouteEstimate:
    distance_km: float
    eta_minutes: float
    source: str  # "haversine" or "osrm"


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance between two WGS84 coordinates in kilometers."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return EARTH_RADIUS_KM * c


def estimate_route(
    lat1: float,
    lon1: float,
    lat2: float,
    lon2: float,
    *,
    use_osrm: bool | None = None,
    speed_kmph: float | None = None,
    osrm_base_url: str | None = None,
    timeout_seconds: float = 2.5,
) -> RouteEstimate:
    """Compute distance (km) and ETA (minutes), using OSRM when enabled with Haversine fallback."""
    should_use_osrm = settings.USE_OSRM if use_osrm is None else use_osrm
    base_url = (osrm_base_url or settings.OSRM_BASE_URL).rstrip("/")
    effective_speed = speed_kmph if speed_kmph is not None else settings.DEFAULT_CITY_SPEED_KMPH
    if effective_speed <= 0:
        effective_speed = 22.0

    if should_use_osrm:
        url = (
            f"{base_url}/route/v1/driving/"
            f"{lon1:.6f},{lat1:.6f};{lon2:.6f},{lat2:.6f}?overview=false"
        )
        try:
            response = httpx.get(url, timeout=timeout_seconds)
            if response.status_code == 200:
                payload = response.json()
                routes = payload.get("routes") or []
                if payload.get("code") == "Ok" and routes:
                    distance_m = float(routes[0]["distance"])
                    duration_s = float(routes[0]["duration"])
                    return RouteEstimate(
                        distance_km=round(distance_m / 1000.0, 3),
                        eta_minutes=round(duration_s / 60.0, 2),
                        source="osrm",
                    )
        except Exception as exc:
            logger.debug("OSRM lookup failed, falling back to Haversine: %s", exc)

    dist_km = haversine_km(lat1, lon1, lat2, lon2)
    eta_min = (dist_km / effective_speed) * 60.0
    return RouteEstimate(
        distance_km=round(dist_km, 3),
        eta_minutes=round(eta_min, 2),
        source="haversine",
    )
