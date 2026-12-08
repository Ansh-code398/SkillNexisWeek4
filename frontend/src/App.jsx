import { useState, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams, useSearchParams } from 'react-router-dom';
import { apiRequest } from './api';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import OrganizationPage from './pages/OrganizationPage';
import InvitationPage from './pages/InvitationPage';
import BoardPage from './pages/BoardPage';

function AuthenticatedRedirect({ user }) {
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get('invite');
  const destination = inviteToken
    ? `/invite/${encodeURIComponent(inviteToken)}`
    : user?.organization
      ? '/'
      : '/organization';

  return <Navigate to={destination} replace />;
}

function InvitationLoginRedirect() {
  const { token } = useParams();
  return <Navigate to={`/login?invite=${encodeURIComponent(token)}`} replace />;
}

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('pm_token');
    if (!token) {
      setLoading(false);
      return;
    }

    apiRequest('/auth/me')
      .then((res) => setUser(res.data))
      .catch(() => localStorage.removeItem('pm_token'))
      .finally(() => setLoading(false));
  }, []);

  const handleAuth = (userData, token) => {
    localStorage.setItem('pm_token', token);
    setUser(userData);
  };

  const handleLogout = () => {
    localStorage.removeItem('pm_token');
    setUser(null);
  };

  if (loading) return <div className="auth-shell">Loading...</div>;

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={user ? <AuthenticatedRedirect user={user} /> : <LoginPage onAuth={handleAuth} />}
        />
        <Route
          path="/register"
          element={user ? <AuthenticatedRedirect user={user} /> : <RegisterPage onAuth={handleAuth} />}
        />
        <Route
          path="/organization"
          element={
            !user ? (
              <Navigate to="/login" replace />
            ) : (
              <OrganizationPage user={user} onAuth={handleAuth} onLogout={handleLogout} />
            )
          }
        />
        <Route
          path="/invite/:token"
          element={
            !user ? (
              <InvitationLoginRedirect />
            ) : (
              <InvitationPage onAuth={handleAuth} />
            )
          }
        />
        <Route
          path="/"
          element={
            !user ? (
              <Navigate to="/login" replace />
            ) : !user.organization ? (
              <Navigate to="/organization" replace />
            ) : (
              <BoardPage
                key={user.organization.id}
                user={user}
                onAuth={handleAuth}
                onLogout={handleLogout}
              />
            )
          }
        />
        <Route path="*" element={<Navigate to={user ? (user.organization ? '/' : '/organization') : '/login'} replace />} />
      </Routes>
    </BrowserRouter>
  );
}
