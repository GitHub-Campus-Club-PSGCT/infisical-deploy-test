// The API address is read at RUNTIME from window.__APP_CONFIG__, which
// config.js sets. It is not a secret. There are no secrets in the frontend:
// everything here is downloaded by every visitor's browser.
const API_BASE_URL = (window.__APP_CONFIG__?.API_BASE_URL || '').replace(/\/+$/, '');

export function apiBaseUrl() {
  return API_BASE_URL;
}

// Small fetch wrapper: sends/receives JSON and throws a readable error.
export async function api(path, { method = 'GET', body, token } = {}) {
  if (!API_BASE_URL) {
    throw new Error('API_BASE_URL is not configured (check the container environment).');
  }
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    // non-JSON response (e.g. an nginx error page)
  }
  if (!res.ok) {
    throw new Error(data?.error || `Request failed with HTTP ${res.status}`);
  }
  return data;
}
