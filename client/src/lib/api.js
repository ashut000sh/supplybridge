const BASE = (import.meta.env?.VITE_API_URL || '').replace(/\/$/, '');

const store = {
  get token() { try { return localStorage.getItem('sb_token'); } catch { return null; } },
  set token(v) { try { v ? localStorage.setItem('sb_token', v) : localStorage.removeItem('sb_token'); } catch { /* ignore */ } },
  get org() { try { return localStorage.getItem('sb_org'); } catch { return null; } },
  set org(v) { try { v ? localStorage.setItem('sb_org', v) : localStorage.removeItem('sb_org'); } catch { /* ignore */ } },
};
export { store };

export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

export async function api(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (store.token) headers.Authorization = `Bearer ${store.token}`;
  if (store.org) headers['X-Org-Id'] = store.org;
  let res;
  try {
    res = await fetch(`${BASE}/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check that the API is running.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && store.token) onUnauthorized();
  if (!res.ok) throw new ApiError(res.status, data.error || `Request failed (${res.status})`);
  return data;
}

api.get = (p) => api(p);
api.post = (p, body = {}) => api(p, { method: 'POST', body });
api.put = (p, body) => api(p, { method: 'PUT', body });
api.patch = (p, body) => api(p, { method: 'PATCH', body });
api.del = (p) => api(p, { method: 'DELETE' });
