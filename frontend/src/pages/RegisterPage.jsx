import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Kanban } from 'lucide-react';
import { apiRequest } from '../api';

export default function RegisterPage({ onAuth }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('invite');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password })
      });
      onAuth(res.user, res.token);
      navigate(inviteToken ? `/invite/${encodeURIComponent(inviteToken)}` : '/organization');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="brand-mark">
          <Kanban size={18} />
          <span>Project Board</span>
        </div>
        <h1 className="auth-title">Create account</h1>
        <p className="auth-subtitle">
          {inviteToken
            ? 'Create an account to accept your organization invitation.'
            : 'Sign up to create an organization or accept an invitation.'}
        </p>

        {error && <div className="error-banner">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="name">Full Name</label>
            <input
              id="name"
              type="text"
              className="input"
              placeholder="Ansh Sharma"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              className="input"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              className="input"
              placeholder="Minimum 6 characters"
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
            {submitting ? 'Creating account...' : 'Continue'}
          </button>
        </form>

        <div className="auth-footer">
          Already registered?{' '}
          <Link to={`/login${inviteToken ? `?invite=${encodeURIComponent(inviteToken)}` : ''}`}>Sign in</Link>
        </div>
      </div>
    </div>
  );
}
