import { useState } from 'react';
import { loginUser, signupUser } from '../lib/api.jsx';
import { Icon } from './Icon.jsx';

export function AuthScreen({ onAuthenticated }) {
  const isReturning = localStorage.getItem('mausam_registered') === 'true';
  const [mode, setMode] = useState(isReturning ? 'login' : 'signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  function switchMode(next) {
    setMode(next);
    setError('');
    setNotice('');
    setPassword('');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setNotice('');

    const cleanEmail = email.trim().toLowerCase();
    if (mode === 'signup' && !name.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signup') {
        await signupUser({ name: name.trim(), email: cleanEmail, password });
        localStorage.setItem('mausam_registered', 'true');
        setPassword('');
        setMode('login');
        setNotice('Account created successfully! Please log in to continue.');
      } else {
        const data = await loginUser({ email: cleanEmail, password });
        localStorage.setItem('mausam_registered', 'true');
        onAuthenticated(data);
      }
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="auth-logo">
            <Icon name="partly" />
          </div>
          <h1>Mausam</h1>
          <p className="auth-tagline">
            Personalized weather, live radar, farm &amp; health insights
          </p>
        </div>

        <div className="segmented auth-tabs" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            aria-pressed={mode === 'login'}
            onClick={() => switchMode('login')}
          >
            Log In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            aria-pressed={mode === 'signup'}
            onClick={() => switchMode('signup')}
          >
            Sign Up
          </button>
        </div>

        <div className="auth-heading">
          <h2>{mode === 'signup' ? 'Create your account' : 'Welcome back'}</h2>
          <p className="sub">
            {mode === 'signup'
              ? 'New to Mausam? Sign up once, then log in to personalize your forecast.'
              : 'Already registered? Log in to view your personalized weather.'}
          </p>
        </div>

        {notice && (
          <div className="auth-banner success" role="status">
            <Icon name="check" className="icon-sm" />
            <span>{notice}</span>
          </div>
        )}

        {error && (
          <div className="auth-banner error" role="alert">
            <Icon name="alert" className="icon-sm" />
            <span>{error}</span>
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          {mode === 'signup' && (
            <label className="auth-field">
              <span>Full Name</span>
              <input
                type="text"
                autoComplete="name"
                maxLength={40}
                placeholder="e.g. Siddhartha Reddy"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>
          )}

          <label className="auth-field">
            <span>Email Address</span>
            <input
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>

          <label className="auth-field">
            <span>Password</span>
            <div className="auth-password-wrap">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                placeholder="At least 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                className="auth-eye"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </label>

          <button type="submit" className="primary-button wide auth-submit" disabled={loading}>
            {loading
              ? (mode === 'signup' ? 'Creating account...' : 'Logging in...')
              : (mode === 'signup' ? 'Create Account' : 'Log In')}
          </button>
        </form>

        <p className="auth-switch">
          {mode === 'signup' ? (
            <>
              Already have an account?{' '}
              <button type="button" className="link-inline" onClick={() => switchMode('login')}>
                Log In
              </button>
            </>
          ) : (
            <>
              New to Mausam?{' '}
              <button type="button" className="link-inline" onClick={() => switchMode('signup')}>
                Sign Up
              </button>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
