"""Unit and API tests for the Django reports backend."""

import json
from django.test import Client, TestCase

from .models import WeatherReport
from .services import REPORT_LIFETIME_MS, create_rate_limiter, now_ms, validate_report_input
from .views import allow_post

GUNTUR = {'lat': 16.3, 'lon': 80.46}


class ReportsServiceTests(TestCase):
    def test_validates_and_rounds_coordinates(self):
        cleaned, err = validate_report_input({
            'type': 'rain',
            'note': '  heavy   drops ',
            'lat': 16.30123,
            'lon': 80.45999,
        })
        self.assertIsNone(err)
        self.assertEqual(cleaned['note'], 'heavy drops')
        self.assertEqual(cleaned['lat'], 16.3)
        self.assertEqual(cleaned['lon'], 80.46)

    def test_rejects_invalid_type_and_location(self):
        self.assertIsNotNone(validate_report_input({'type': 'aliens', **GUNTUR})[1])
        self.assertIsNotNone(validate_report_input({'type': 'rain', 'lat': 'x', 'lon': 1})[1])
        self.assertIsNotNone(validate_report_input({'type': 'rain', 'lat': 95, 'lon': 1})[1])
        self.assertIsNotNone(validate_report_input(None)[1])

    def test_clamps_text_lengths(self):
        cleaned, err = validate_report_input({
            'type': 'fog',
            'note': 'x' * 500,
            'name': 'y' * 100,
            **GUNTUR,
        })
        self.assertIsNone(err)
        self.assertEqual(len(cleaned['note']), 140)
        self.assertEqual(len(cleaned['name']), 24)

    def test_rate_limiter_enforces_window(self):
        allow = create_rate_limiter(limit=2, window_ms=1000)
        self.assertTrue(allow('x', 0))
        self.assertTrue(allow('x', 1))
        self.assertFalse(allow('x', 2))
        self.assertTrue(allow('y', 2))
        self.assertTrue(allow('x', 2000))


class ReportsApiTests(TestCase):
    def setUp(self):
        self.client = Client()
        allow_post.reset()

    def _post_json(self, url, payload):
        body = payload if isinstance(payload, str) else json.dumps(payload)
        return self.client.post(url, data=body, content_type='application/json')

    def test_create_list_nearby_and_confirm(self):
        res = self._post_json('/api/reports', {
            'type': 'rain',
            'note': 'Started just now',
            'name': 'Test',
            'place': 'Guntur',
            **GUNTUR,
        })
        self.assertEqual(res.status_code, 201)
        report = res.json()['report']
        self.assertEqual(report['confirms'], 0)

        near = self.client.get('/api/reports?lat=16.3&lon=80.46')
        self.assertEqual(near.status_code, 200)
        self.assertEqual(near.json()['reports'][0]['id'], report['id'])

        far = self.client.get('/api/reports?lat=28.6&lon=77.2')
        self.assertEqual(far.status_code, 200)
        self.assertEqual(len(far.json()['reports']), 0)

        confirm = self._post_json(f"/api/reports/{report['id']}/confirm", {})
        self.assertEqual(confirm.status_code, 200)
        self.assertEqual(confirm.json()['report']['confirms'], 1)

    def test_excludes_expired_reports(self):
        old_time = now_ms() - REPORT_LIFETIME_MS - 5000
        WeatherReport.objects.create(type='fog', lat=16.3, lon=80.46, at=old_time)
        res = self.client.get('/api/reports?lat=16.3&lon=80.46')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(res.json()['reports']), 0)

    def test_rejects_bad_requests(self):
        self.assertEqual(self._post_json('/api/reports', '{not json').status_code, 400)
        self.assertEqual(self._post_json('/api/reports', {'type': 'aliens', **GUNTUR}).status_code, 400)
        self.assertEqual(self.client.get('/api/reports').status_code, 400)
        self.assertEqual(self._post_json('/api/reports/not-a-uuid/confirm', {}).status_code, 404)

    def test_rate_limits_rapid_posting(self):
        for _ in range(6):
            res = self._post_json('/api/reports', {'type': 'clear', **GUNTUR})
            self.assertEqual(res.status_code, 201)
        blocked = self._post_json('/api/reports', {'type': 'clear', **GUNTUR})
        self.assertEqual(blocked.status_code, 429)


class AuthApiTests(TestCase):
    def setUp(self):
        self.client = Client()

    def _post_json(self, url, payload):
        return self.client.post(url, data=json.dumps(payload), content_type='application/json')

    def test_signup_then_login_and_me(self):
        signup = self._post_json('/api/auth/signup', {
            'name': 'Siddhartha',
            'email': 'sid@example.com',
            'password': 'secret123',
        })
        self.assertEqual(signup.status_code, 201)
        self.assertNotIn('token', signup.json())
        self.assertEqual(signup.json()['user']['email'], 'sid@example.com')

        dup = self._post_json('/api/auth/signup', {
            'name': 'Siddhartha',
            'email': 'sid@example.com',
            'password': 'secret123',
        })
        self.assertEqual(dup.status_code, 409)

        login = self._post_json('/api/auth/login', {
            'email': 'sid@example.com',
            'password': 'secret123',
        })
        self.assertEqual(login.status_code, 200)
        token = login.json()['token']
        self.assertTrue(token)

        me = self.client.get('/api/auth/me', HTTP_AUTHORIZATION=f'Bearer {token}')
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()['user']['name'], 'Siddhartha')

    def test_rejects_invalid_signup_and_login(self):
        self.assertEqual(self._post_json('/api/auth/signup', {'name': '', 'email': 'bad', 'password': '123'}).status_code, 400)
        self.assertEqual(self._post_json('/api/auth/login', {'email': 'nobody@example.com', 'password': 'wrong'}).status_code, 401)
        self.assertEqual(self.client.get('/api/auth/me').status_code, 401)
