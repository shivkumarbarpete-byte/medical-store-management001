import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { CardSkeleton } from '../components/LoadingSkeleton';
import EmptyState from '../components/EmptyState';

export default function DashboardPage() {
  const { user } = useAuth();
  const { showError } = useToast();
  const [stores, setStores] = useState([]);
  const [stats, setStats] = useState([]);
  const [assignedDeliveries, setAssignedDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const storesRes = await api.get('/stores');
        const allStores = storesRes.data.stores || [];
        if (!active) return;
        setStores(allStores);

        const cards = [];

        if (user?.role === 'Owner') {
          const [staffRes, medRes, supRes] = await Promise.all([
            api.get('/users/staff?limit=1'),
            api.get('/medicines?limit=1'),
            api.get('/suppliers?limit=1'),
          ]);
          cards.push(
            { label: 'Total Medical Branches', value: allStores.length, to: '/owner/stores', cta: 'Manage Stores' },
            { label: 'Total Staff Accounts', value: staffRes.data.pagination?.total ?? 0, to: '/owner/staff', cta: 'Manage Staff' },
            { label: 'Active Medicines', value: medRes.data.pagination?.total ?? 0, to: '/inventory', cta: 'Open Inventory' },
            { label: 'Registered Suppliers', value: supRes.data.pagination?.total ?? 0, to: '/inventory', cta: 'View Suppliers' }
          );
        } else if (['Pharmacist', 'Staff'].includes(user?.role)) {
          const firstStoreId = (user.assignedStores?.[0]?._id || user.assignedStores?.[0]) || '';
          const [medRes, orderRes, alertRes] = await Promise.all([
            api.get('/medicines?limit=1'),
            firstStoreId ? api.get(`/stores/${firstStoreId}/orders?limit=1`) : Promise.resolve({ data: {} }),
            firstStoreId ? api.get(`/stores/${firstStoreId}/alerts`) : Promise.resolve({ data: {} }),
          ]);
          const alerts = alertRes.data?.alerts || {};
          const alertCount =
            (alerts.expired?.length || 0) +
            (alerts.expiringIn30Days?.length || 0) +
            (alerts.lowStock?.length || 0);
          cards.push(
            { label: 'Assigned Branches', value: user.assignedStores?.length || 0, to: '/billing', cta: 'Open Counter Billing' },
            { label: 'Branch Orders', value: orderRes.data?.pagination?.total ?? 0, to: '/store-orders', cta: 'Review Orders' },
            { label: 'Urgent Alerts (Expired / 30d / Low)', value: alertCount, to: '/inventory', cta: 'Check Alerts' },
            { label: 'Catalog Medicines', value: medRes.data?.pagination?.total ?? 0, to: '/inventory', cta: 'Browse Medicines' }
          );
        } else if (user?.role === 'Customer') {
          const ordersRes = await api.get('/orders/my?limit=1');
          cards.push(
            { label: 'Mere Orders (My Orders)', value: ordersRes.data?.pagination?.total ?? 0, to: '/order', cta: 'Track / Place Order' },
            { label: 'Available Betul Branches', value: allStores.length, to: '/order', cta: 'Order Medicine' }
          );
        } else if (user?.role === 'Delivery') {
          const delivRes = await api.get('/deliveries/my?limit=10');
          if (active) {
            setAssignedDeliveries(delivRes.data?.items || []);
          }
          cards.push(
            {
              label: 'Meri Deliveries (Assigned Orders)',
              value: delivRes.data?.pagination?.total ?? 0,
              to: '/deliveries',
              cta: 'Open Deliveries',
            },
            {
              label: 'Assigned Branches',
              value: user.assignedStores?.length || 0,
              to: '/deliveries',
              cta: 'View Orders',
            }
          );
        }

        if (active) setStats(cards);
      } catch (err) {
        if (active) showError(err, 'Dashboard load karne mein dikkat aayi');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [user, showError]);

  return (
    <div className="container">
      <div className="card">
        <h2>Namaste, {user?.name}</h2>
        <p style={{ marginTop: '0.4rem' }}>
          Role: <span className="badge">{user?.role}</span>
        </p>
        {user?.assignedStores?.length > 0 && (
          <p className="muted" style={{ marginTop: '0.5rem' }}>
            Assigned Branches: {user.assignedStores.map((s) => s.name || s).join(', ')}
          </p>
        )}
      </div>

      {loading ? (
        <CardSkeleton count={3} />
      ) : (
        <>
          <div className="grid" style={{ marginBottom: '1rem' }}>
            {stats.map((c, idx) => (
              <div className="card stat-card" key={idx}>
                <div>
                  <div className="muted">{c.label}</div>
                  <div className="stat-value">{c.value}</div>
                </div>
                {c.to ? (
                  <Link className="btn btn-outline btn-sm" to={c.to}>
                    {c.cta} →
                  </Link>
                ) : (
                  <span className="muted">{c.cta}</span>
                )}
              </div>
            ))}
          </div>

          {user?.role === 'Delivery' && (
            <div className="card" style={{ marginBottom: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h3>Meri Assigned Deliveries ({assignedDeliveries.length})</h3>
                <Link className="btn btn-sm" to="/deliveries">
                  Deliveries Page Kholein →
                </Link>
              </div>
              {assignedDeliveries.length === 0 ? (
                <p className="muted" style={{ marginTop: '0.5rem' }}>
                  Abhi aapko koi delivery assign nahi hui hai.
                </p>
              ) : (
                assignedDeliveries.map((d) => (
                  <div
                    key={d._id}
                    style={{
                      padding: '0.6rem 0',
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <strong>{d.orderNumber}</strong> — <span className="badge">{d.status}</span> | ₹
                    {d.totalAmount} ({d.paymentMethod})
                    <div className="muted">
                      {d.customerId?.name || 'Customer'} ({d.deliveryAddress?.phone || d.customerId?.phone || 'N/A'}) —{' '}
                      {d.deliveryAddress?.line1 || 'N/A'}, {d.deliveryAddress?.city || 'Betul'}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          <h3 style={{ margin: '1rem 0 0.75rem' }}>Hamari Medical Branches (Betul, MP)</h3>
          {stores.length === 0 ? (
            <EmptyState
              title="Koi active store nahi mila"
              description="Seed script chalayein ya Owner settings se branch check karein."
            />
          ) : (
            <div className="grid">
              {stores.map((store) => (
                <div className="card" key={store._id}>
                  <h3>{store.name}</h3>
                  <p className="muted">
                    {store.address?.line1}, {store.address?.city}
                  </p>
                  <p style={{ marginTop: '0.5rem' }}>
                    <strong>Timings:</strong> {store.timings}
                  </p>
                  <p>
                    <strong>Phone / WhatsApp:</strong> {store.phone}
                  </p>
                  <p className="muted" style={{ marginTop: '0.35rem' }}>
                    Online Payment: {store.onlinePaymentEnabled ? 'ON' : 'OFF'} | Delivery:{' '}
                    {store.deliveryEnabled ? 'ON' : 'OFF'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
