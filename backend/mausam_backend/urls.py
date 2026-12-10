"""URL configuration for mausam_backend project."""

from pathlib import Path
from django.conf import settings
from django.contrib import admin
from django.http import FileResponse, Http404, HttpResponse
from django.urls import include, path, re_path

FRONTEND_DIST = Path(settings.BASE_DIR).parent / 'frontend' / 'dist'


def serve_spa(request, resource=''):
    """Serve built React assets and fallback to index.html for SPA routes."""
    if not FRONTEND_DIST.exists():
        return HttpResponse(
            'Frontend not built yet. Run "npm run build" in frontend/ or open http://localhost:5173.',
            content_type='text/plain',
            status=200,
        )
    if resource:
        target = (FRONTEND_DIST / resource).resolve()
        if target.is_file() and str(target).startswith(str(FRONTEND_DIST.resolve())):
            return FileResponse(open(target, 'rb'))
        if '.' in Path(resource).name:
            raise Http404('Asset not found')
    index_file = FRONTEND_DIST / 'index.html'
    if not index_file.is_file():
        raise Http404('index.html not found')
    return FileResponse(open(index_file, 'rb'), content_type='text/html; charset=utf-8')


urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/', include('reports.urls')),
    re_path(r'^(?P<resource>.*)$', serve_spa),
]
