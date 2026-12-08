export async function apiRequest(path, options = {}) {
  const token = localStorage.getItem('pm_token');
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers
  };

  const response = await fetch(`/api${path}`, { ...options, headers });
  const text = await response.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error('Server unreachable. Make sure the backend is running.');
  }

  if (!response.ok) throw new Error(data.error || 'Request failed');
  return data;
}
