"""Validation, distance calculation, and rate-limiting helpers for reports."""

import math
import os
import re
import threading
import time

REPORT_TYPES = frozenset({
    'clear', 'rain', 'heavyRain', 'waterlogging', 'storm', 'fog', 'heat', 'dust',
})
REPORT_LIFETIME_MS = 6 * 60 * 60 * 1000
MAX_NOTE = 140
MAX_NAME = 24
MAX_PLACE = 60
MAX_STORED = 500
EARTH_KM = 6371.0


def now_ms():
    """Return current Unix time in milliseconds."""
    return int(time.time() * 1000)


def distance_km(lat1, lon1, lat2, lon2):
    """Haversine great-circle distance in kilometers."""
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    h = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lon / 2) ** 2
    )
    return 2 * EARTH_KM * math.asin(math.sqrt(h))


def clean_text(value, max_len):
    """Normalize whitespace and clamp text length."""
    if value is None:
        return ''
    collapsed = re.sub(r'\s+', ' ', str(value)).strip()
    return collapsed[:max_len]


def validate_report_input(data):
    """Validate and normalize a report payload. Returns (cleaned, error)."""
    if not isinstance(data, dict):
        return None, 'Invalid request'

    report_type = data.get('type')
    if report_type not in REPORT_TYPES:
        return None, 'Unknown report type'

    try:
        lat = float(data.get('lat'))
        lon = float(data.get('lon'))
    except (TypeError, ValueError):
        return None, 'Invalid location'

    if not (math.isfinite(lat) and math.isfinite(lon) and abs(lat) <= 90 and abs(lon) <= 180):
        return None, 'Invalid location'

    return {
        'type': report_type,
        'note': clean_text(data.get('note'), MAX_NOTE),
        'name': clean_text(data.get('name'), MAX_NAME),
        'place': clean_text(data.get('place'), MAX_PLACE),
        'lat': round(lat, 2),
        'lon': round(lon, 2),
    }, None


def create_rate_limiter(limit=6, window_ms=60000):
    """Create a thread-safe sliding-window per-IP rate limiter."""
    hits = {}
    lock = threading.Lock()

    def allow(key, current_ms=None):
        ts = now_ms() if current_ms is None else current_ms
        with lock:
            recent = [t for t in hits.get(key, []) if ts - t < window_ms]
            if len(recent) >= limit:
                hits[key] = recent
                return False
            recent.append(ts)
            hits[key] = recent
            return True

    def reset():
        with lock:
            hits.clear()

    allow.reset = reset
    return allow


def get_client_ip(request):
    """Extract client IP, honoring X-Forwarded-For when TRUST_PROXY is set."""
    if os.environ.get('TRUST_PROXY'):
        forwarded = request.headers.get('X-Forwarded-For', '')
        first = forwarded.split(',')[0].strip()
        if first:
            return first
    return request.META.get('REMOTE_ADDR') or 'unknown'
