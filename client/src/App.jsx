import { useEffect } from 'react';
import { Router, matchPath, useLocation, useNavigate } from './lib/router.jsx';
import { AuthProvider, useAuth } from './lib/auth.jsx';
import { ToastProvider } from './lib/toast.jsx';
import Layout from './components/Layout.jsx';
import { Loading } from './components/ui.jsx';
import Landing from './pages/Landing.jsx';
import { Login, Register } from './pages/Auth.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Suppliers from './pages/Suppliers.jsx';
import SupplierProfile from './pages/SupplierProfile.jsx';
import Network from './pages/Network.jsx';
import Requests from './pages/Requests.jsx';
import RequestForm from './pages/RequestForm.jsx';
import RequestDetail from './pages/RequestDetail.jsx';
import Inbox from './pages/Inbox.jsx';
import QuoteDetail from './pages/QuoteDetail.jsx';
import Quotations from './pages/Quotations.jsx';
import Orders from './pages/Orders.jsx';
import OrderDetail from './pages/OrderDetail.jsx';
import Reports from './pages/Reports.jsx';
import Catalog from './pages/Catalog.jsx';
import Notifications from './pages/Notifications.jsx';
import Settings from './pages/Settings.jsx';
import Audit from './pages/Audit.jsx';
import Admin from './pages/Admin.jsx';
import NotFound from './pages/NotFound.jsx';

// need: 'buyer' | 'supplier' | 'owner' | 'admin' | 'org'
const ROUTES = [
  { path: '/dashboard', el: Dashboard, need: 'org' },
  { path: '/requests', el: Requests, need: 'buyer' },
  { path: '/requests/new', el: RequestForm, need: 'buyer' },
  { path: '/requests/:id/edit', el: RequestForm, need: 'buyer' },
  { path: '/requests/:id', el: RequestDetail, need: 'buyer' },
  { path: '/suppliers', el: Suppliers, need: 'buyer' },
  { path: '/suppliers/:id', el: SupplierProfile, need: 'buyer' },
  { path: '/network', el: Network, need: 'org' },
  { path: '/inbox', el: Inbox, need: 'supplier' },
  { path: '/inbox/:id', el: QuoteDetail, need: 'supplier' },
  { path: '/quotations', el: Quotations, need: 'supplier' },
  { path: '/orders', el: Orders, need: 'org' },
  { path: '/orders/:id', el: OrderDetail, need: 'org' },
  { path: '/reports', el: Reports, need: 'buyer' },
  { path: '/catalog', el: Catalog, need: 'supplier' },
  { path: '/notifications', el: Notifications, need: 'org' },
  { path: '/settings', el: Settings, need: 'org' },
  { path: '/audit', el: Audit, need: 'owner' },
  { path: '/admin', el: Admin, need: 'admin' },
];

function Redirect({ to }) {
  const navigate = useNavigate();
  useEffect(() => { navigate(to, { replace: true }); }, [to, navigate]);
  return null;
}

function Routes() {
  const auth = useAuth();
  const { pathname } = useLocation();

  if (auth.loading) return <div className="grid min-h-screen place-items-center"><Loading label="Loading SupplyBridge…" /></div>;

  if (pathname === '/') return auth.user ? <Redirect to={auth.org ? '/dashboard' : '/admin'} /> : <Landing />;
  if (pathname === '/login' || pathname === '/register') {
    if (auth.user) return <Redirect to={auth.org ? '/dashboard' : '/admin'} />;
    return pathname === '/login' ? <Login /> : <Register />;
  }
  if (!auth.user) return <Redirect to="/login" />;

  for (const r of ROUTES) {
    const params = matchPath(r.path, pathname);
    if (!params) continue;
    const allowed = {
      org: Boolean(auth.org), buyer: auth.isBuyer, supplier: auth.isSupplier, owner: auth.isOwner, admin: auth.user.is_platform_admin,
    }[r.need];
    if (!allowed) {
      if (!auth.org && auth.user.is_platform_admin) return <Redirect to="/admin" />;
      return <Layout><NotFound message="This page is not available for your organisation or role." /></Layout>;
    }
    const Page = r.el;
    return <Layout><Page key={`${auth.org?.id}${pathname}`} params={params} /></Layout>;
  }
  return <Layout><NotFound /></Layout>;
}

export default function App() {
  return (
    <Router>
      <ToastProvider>
        <AuthProvider>
          <Routes />
        </AuthProvider>
      </ToastProvider>
    </Router>
  );
}
