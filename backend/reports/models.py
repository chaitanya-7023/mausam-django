"""Database models for community weather reports."""

import uuid
from django.db import models


class WeatherReport(models.Model):
    """A crowd-sourced weather observation near a rounded coordinate."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    type = models.CharField(max_length=20)
    note = models.CharField(max_length=140, blank=True, default='')
    name = models.CharField(max_length=24, blank=True, default='')
    place = models.CharField(max_length=60, blank=True, default='')
    lat = models.FloatField()
    lon = models.FloatField()
    at = models.BigIntegerField(db_index=True)
    confirms = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ['-at']

    def to_dict(self, km=None):
        """Serialize the report to the JSON shape expected by the frontend."""
        data = {
            'id': str(self.id),
            'type': self.type,
            'note': self.note,
            'name': self.name,
            'place': self.place,
            'lat': self.lat,
            'lon': self.lon,
            'at': self.at,
            'confirms': self.confirms,
        }
        if km is not None:
            data['km'] = km
        return data
