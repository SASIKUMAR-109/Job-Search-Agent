import { useState } from 'react';

export default function LoginScreen({ onAuthenticated }) {
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!password) return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not sign in.');
      }
      setPassword('');
      onAuthenticated();
    } catch (err) {
      setError(err.message || 'Incorrect password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-shell">
      <form className="login-card" onSubmit={handleSubmit}>
        <p className="eyebrow">Personal Job Search Agent</p>
        <h1 className="login-title">Sign in</h1>
        <p className="login-subtitle">
          Enter your dashboard password to view jobs, resume matching, and company filters.
        </p>

        {error && (
          <div className="inline-error-box" role="alert">
            {error}
          </div>
        )}

        <label className="field-block">
          <span className="field-label">Password</span>
          <input
            type="password"
            className="text-input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password"
            autoComplete="current-password"
            required
            autoFocus
          />
        </label>

        <button
          type="submit"
          className="apply-btn login-submit-btn"
          disabled={submitting || !password}
        >
          {submitting ? 'Checking...' : 'Unlock Dashboard'}
        </button>
      </form>
    </div>
  );
}
