"""URL routing for the reports API."""

from django.urls import path
from . import auth_views, views

urlpatterns = [
    path('health', views.health_check, name='health-check'),
    path('auth/signup', auth_views.signup_view, name='auth-signup'),
    path('auth/login', auth_views.login_view, name='auth-login'),
    path('auth/me', auth_views.me_view, name='auth-me'),
    path('reports', views.reports_collection, name='reports-collection'),
    path('reports/<str:report_id>/confirm', views.confirm_report, name='confirm-report'),
]
