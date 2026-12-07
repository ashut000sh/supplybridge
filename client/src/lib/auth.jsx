import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setUnauthorizedHandler, store } from './api.js';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: Boolean(store.token), user: null, memberships: [] });
  const [orgId, setOrgId] = useState(store.org);

  const applySession = useCallback(({ token, user, memberships }) => {
    if (token) store.token = token;
    const current = memberships.find((m) => m.id === store.org) || memberships[0] || null;
    store.org = current?.id || null;
    setOrgId(current?.id || null);
    setState({ loading: false, user, memberships });
  }, []);

  const logout = useCallback(() => {
    store.token = null;
    store.org = null;
    setOrgId(null);
    setState({ loading: false, user: null, memberships: [] });
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    if (!store.token) return;
    api.get('/auth/me').then(applySession).catch(logout);
  }, [applySession, logout]);

  const value = useMemo(() => {
    const org = state.memberships.find((m) => m.id === orgId) || null;
    return {
      ...state,
      org,
      isBuyer: Boolean(org && org.org_type !== 'supplier' && org.role !== 'supplier_staff'),
      isSupplier: Boolean(org && org.org_type !== 'buyer' && org.role !== 'procurement_officer'),
      isOwner: org?.role === 'owner',
      async login(email, password) { applySession(await api.post('/auth/login', { email, password })); },
      async register(payload) { applySession(await api.post('/auth/register', payload)); },
      async refresh() { applySession({ ...(await api.get('/auth/me')) }); },
      switchOrg(id) { store.org = id; setOrgId(id); },
      setUser(user) { setState((s) => ({ ...s, user })); },
      logout,
    };
  }, [state, orgId, applySession, logout]);

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
