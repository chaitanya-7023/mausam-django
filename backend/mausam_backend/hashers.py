"""Password hashing tuned for Render's free plan.

Django's default PBKDF2 setting takes about 4 seconds per password on a free Render
instance (0.1 CPU), which made signup and login time out. 600,000 iterations is the
OWASP recommendation for PBKDF2-SHA256 and takes about half as long. Existing
passwords keep working, because each stored hash records its own iteration count.
"""

from django.contrib.auth.hashers import PBKDF2PasswordHasher


class RenderPBKDF2PasswordHasher(PBKDF2PasswordHasher):
    iterations = 600_000
