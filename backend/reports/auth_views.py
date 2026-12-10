"""Authentication API views: signup, login, and current user."""

import json
import re

from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.core import signing
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST

EMAIL_RE = re.compile(r'^[^@\s]+@[^@\s]+\.[^@\s]+$')
TOKEN_MAX_AGE_SECONDS = 30 * 24 * 60 * 60
signer = signing.TimestampSigner(salt='mausam-auth')


def _json_response(payload, status=200):
    resp = JsonResponse(payload, status=status)
    resp['Cache-Control'] = 'no-store'
    return resp


def _parse_body(request):
    try:
        data = json.loads(request.body.decode('utf-8'))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return None
    return data if isinstance(data, dict) else None


def _user_dict(user):
    return {
        'id': user.id,
        'name': user.first_name or user.username,
        'email': user.email or user.username,
    }


@csrf_exempt
@require_POST
def signup_view(request):
    """Register a new user account without auto-logging in."""
    data = _parse_body(request)
    if data is None:
        return _json_response({'error': 'Invalid request'}, status=400)

    name = re.sub(r'\s+', ' ', str(data.get('name') or '')).strip()[:40]
    email = str(data.get('email') or '').strip().lower()
    password = str(data.get('password') or '')

    if not name:
        return _json_response({'error': 'Full name is required.'}, status=400)
    if not EMAIL_RE.match(email):
        return _json_response({'error': 'Please enter a valid email address.'}, status=400)
    if len(password) < 6:
        return _json_response({'error': 'Password must be at least 6 characters.'}, status=400)

    if User.objects.filter(username=email).exists() or User.objects.filter(email=email).exists():
        return _json_response({'error': 'An account with this email already exists. Please log in.'}, status=409)

    user = User.objects.create_user(
        username=email,
        email=email,
        password=password,
        first_name=name,
    )
    return _json_response({
        'message': 'Account created successfully. Please log in.',
        'user': _user_dict(user),
    }, status=201)


@csrf_exempt
@require_POST
def login_view(request):
    """Authenticate an existing user and return a signed token."""
    data = _parse_body(request)
    if data is None:
        return _json_response({'error': 'Invalid request'}, status=400)

    email = str(data.get('email') or '').strip().lower()
    password = str(data.get('password') or '')
    if not email or not password:
        return _json_response({'error': 'Email and password are required.'}, status=400)

    user = authenticate(request, username=email, password=password)
    if user is None:
        return _json_response({'error': 'Invalid email or password.'}, status=401)

    token = signer.sign(str(user.id))
    return _json_response({
        'token': token,
        'user': _user_dict(user),
    }, status=200)


@require_GET
def me_view(request):
    """Return the authenticated user for a valid Bearer token."""
    auth_header = request.headers.get('Authorization', '')
    if not auth_header.startswith('Bearer '):
        return _json_response({'error': 'Authentication required.'}, status=401)
    token = auth_header[7:].strip()
    try:
        user_id = signer.unsign(token, max_age=TOKEN_MAX_AGE_SECONDS)
        user = User.objects.get(id=int(user_id))
    except (signing.BadSignature, signing.SignatureExpired, ValueError, User.DoesNotExist):
        return _json_response({'error': 'Invalid or expired session.'}, status=401)
    return _json_response({'user': _user_dict(user)}, status=200)
