"""Lightweight CORS middleware so the React frontend can call the Django API."""

from django.http import HttpResponse


class CorsMiddleware:
    """Attach CORS headers to API responses and handle OPTIONS preflight."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.method == 'OPTIONS' and request.path.startswith('/api/'):
            response = HttpResponse(status=204)
        else:
            response = self.get_response(request)

        if request.path.startswith('/api/'):
            origin = request.headers.get('Origin', '*')
            response['Access-Control-Allow-Origin'] = origin or '*'
            response['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS'
            response['Access-Control-Allow-Headers'] = 'Content-Type, Authorization'
        return response
