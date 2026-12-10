"""HTTP views for the community weather reports API."""

import json
import math
import uuid

from django.db.models import F
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_http_methods, require_POST

from .models import WeatherReport
from .services import (
    MAX_STORED,
    REPORT_LIFETIME_MS,
    create_rate_limiter,
    distance_km,
    get_client_ip,
    now_ms,
    validate_report_input,
)

MAX_BODY_BYTES = 2048
allow_post = create_rate_limiter()


def json_response(payload, status=200):
    """Return a non-cached JSON response."""
    resp = JsonResponse(payload, status=status)
    resp['Cache-Control'] = 'no-store'
    return resp


def _prune_old_and_excess(cutoff_ms):
    WeatherReport.objects.filter(at__lte=cutoff_ms).delete()
    excess_ids = list(
        WeatherReport.objects.order_by('-at').values_list('id', flat=True)[MAX_STORED:]
    )
    if excess_ids:
        WeatherReport.objects.filter(id__in=excess_ids).delete()


@require_GET
def health_check(request):
    """Simple health probe endpoint."""
    return json_response({'status': 'ok'})


@csrf_exempt
@require_http_methods(['GET', 'POST'])
def reports_collection(request):
    """List nearby active reports (GET) or create a new report (POST)."""
    if request.method == 'GET':
        lat_raw = request.GET.get('lat')
        lon_raw = request.GET.get('lon')
        if not lat_raw or not lon_raw:
            return json_response({'error': 'lat and lon are required'}, status=400)
        try:
            lat = float(lat_raw)
            lon = float(lon_raw)
        except ValueError:
            return json_response({'error': 'lat and lon are required'}, status=400)
        if not (math.isfinite(lat) and math.isfinite(lon)):
            return json_response({'error': 'lat and lon are required'}, status=400)

        try:
            radius_km = float(request.GET.get('radius') or 100)
        except ValueError:
            radius_km = 100.0
        if not math.isfinite(radius_km) or radius_km <= 0:
            radius_km = 100.0
        radius_km = min(radius_km, 3000.0)

        cutoff = now_ms() - REPORT_LIFETIME_MS
        active = WeatherReport.objects.filter(at__gt=cutoff).order_by('-at')
        nearby = []
        for report in active:
            km = round(distance_km(lat, lon, report.lat, report.lon))
            if km <= radius_km:
                nearby.append(report.to_dict(km=km))
        return json_response({'reports': nearby})

    # POST
    if not allow_post(get_client_ip(request)):
        return json_response({'error': 'Too many reports. Please wait a minute.'}, status=429)

    if len(request.body) > MAX_BODY_BYTES:
        return json_response({'error': 'Request too large'}, status=400)

    try:
        payload = json.loads(request.body.decode('utf-8'))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return json_response({'error': 'Invalid request'}, status=400)

    cleaned, error = validate_report_input(payload)
    if error:
        return json_response({'error': error}, status=400)

    current = now_ms()
    report = WeatherReport.objects.create(
        type=cleaned['type'],
        note=cleaned['note'],
        name=cleaned['name'],
        place=cleaned['place'],
        lat=cleaned['lat'],
        lon=cleaned['lon'],
        at=current,
        confirms=0,
    )
    _prune_old_and_excess(current - REPORT_LIFETIME_MS)
    return json_response({'report': report.to_dict()}, status=201)


@csrf_exempt
@require_POST
def confirm_report(request, report_id):
    """Increment the confirmation count for an existing report."""
    if not allow_post(get_client_ip(request)):
        return json_response({'error': 'Too many requests. Please wait a minute.'}, status=429)

    try:
        parsed_id = uuid.UUID(str(report_id))
    except ValueError:
        return json_response({'error': 'Report not found'}, status=404)

    updated = WeatherReport.objects.filter(id=parsed_id).update(confirms=F('confirms') + 1)
    if not updated:
        return json_response({'error': 'Report not found'}, status=404)

    report = WeatherReport.objects.get(id=parsed_id)
    return json_response({'report': report.to_dict()}, status=200)
