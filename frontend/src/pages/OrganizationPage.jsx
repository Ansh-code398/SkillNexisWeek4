import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, LogOut } from 'lucide-react';
import { apiRequest } from '../api';

export default function OrganizationPage({ user, onAuth, onLogout }) {
  const navigate = useNavigate();
  const [organization, setOrganization] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!organization.trim()) return;
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest('/auth/organization', {
        method: 'POST',
        body: JSON.stringify({ organization: organization.trim() })
      });
      onAuth(res.user, res.token);
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="brand-mark">
            <Building2 size={18} />
            <span>Organization Setup</span>
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            style={{ padding: '0.35rem 0.65rem', fontSize: '0.8rem' }}
            onClick={onLogout}
          >
            <LogOut size={14} />
            <span>Sign out</span>
          </button>
        </div>

        <h1 className="auth-title">Welcome, {user?.name}</h1>
        <p className="auth-subtitle">
            Create an orgranization to get started
        </p>

        {error && <div className="error-banner">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="organization">Organization Name</label>
            <input
              id="organization"
              type="text"
              className="input"
              placeholder="e.g. Acme Studio"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              required
              autoFocus
            />
          </div>
          <button type="submit" className="btn btn-primary btn-full" disabled={submitting}>
            {submitting ? 'Creating...' : user?.organization ? 'Create Another Organization' : 'Create Organization'}
          </button>
        </form>
      </div>
    </div>
  );
}
