import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Building2 } from 'lucide-react';
import { apiRequest } from '../api';

export default function InvitationPage({ onAuth }) {
  const { token } = useParams();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleAccept = async () => {
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest('/auth/invitations/accept', {
        method: 'POST',
        body: JSON.stringify({ token })
      });
      onAuth(res.user, res.token);
      navigate('/', { replace: true });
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
          <Building2 size={18} />
          <span>Organization Invitation</span>
        </div>
        <h1 className="auth-title">Join the organization</h1>
        <p className="auth-subtitle">
          Accept this invitation to join. You must be signed in with the email address it was sent to.
        </p>

        {error && <div className="error-banner">{error}</div>}

        <button type="button" className="btn btn-primary btn-full" onClick={handleAccept} disabled={submitting}>
          {submitting ? 'Accepting...' : 'Accept Invitation'}
        </button>
      </div>
    </div>
  );
}
