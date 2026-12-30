import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { CardSkeleton } from '../components/LoadingSkeleton';
import EmptyState from '../components/EmptyState';
import ConfirmDialog from '../components/ConfirmDialog';

export default function StoreOrdersPage() {
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();

  const [stores, setStores] = useState([]);
  const [selectedStoreId, setSelectedStoreId] = useState('');
  const [orders, setOrders] = useState([]);
  const [deliveryPersons, setDeliveryPersons] = useState([]);
  const [selectedDelivery, setSelectedDelivery] = useState({});
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState('');
  const [rejectReasons, setRejectReasons] = useState({});
  const [rejectConfirmOrder, setRejectConfirmOrder] = useState(null);
  const [newOrderIds, setNewOrderIds] = useState(new Set());
  const [lastRefreshed, setLastRefreshed] = useState(null);
  const seenIdsRef = useRef(new Set());

  useEffect(() => {
    api
      .get('/stores')
      .then((res) => {
        const all = res.data.stores || [];
        const allowed =
          user?.role === 'Owner'
            ? all
            : all.filter((s) =>
                (user?.assignedStores || []).some((a) => (a._id || a) === s._id)
              );
        setStores(allowed);
        if (allowed.length > 0) setSelectedStoreId(allowed[0]._id);
      })
      .catch((err) => showError(err));
  }, [user, showError]);

  const loadOrders = async ({ silent = false } = {}) => {
    if (!selectedStoreId) return;
    if (!silent) setLoading(true);
    try {
      const [ordRes, dpRes] = await Promise.all([
        api.get(`/stores/${selectedStoreId}/orders`),
        api.get(`/stores/${selectedStoreId}/delivery-persons`),
      ]);
      const items = ordRes.data.items || [];
      setDeliveryPersons(dpRes.data.deliveryPersons || []);
      if (seenIdsRef.current.size > 0) {
        const fresh = new Set();
        items.forEach((o) => {
          if (!seenIdsRef.current.has(o._id)) fresh.add(o._id);
        });
        if (fresh.size > 0) setNewOrderIds(fresh);
      }
      seenIdsRef.current = new Set(items.map((o) => o._id));
      setOrders(items);
      setLastRefreshed(new Date());
    } catch (err) {
      if (!silent) showError(err, 'Orders load nahi ho sake');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    seenIdsRef.current = new Set();
    setNewOrderIds(new Set());
    loadOrders();
  }, [selectedStoreId]);

  // Auto-refresh every 30 seconds
  useEffect(() => {
    if (!selectedStoreId) return undefined;
    const interval = setInterval(() => {
      loadOrders({ silent: true });
    }, 30000);
    return () => clearInterval(interval);
  }, [selectedStoreId]);

  const handleStatus = async (orderId, status) => {
    setActionId(orderId);
    try {
      await api.patch(`/stores/${selectedStoreId}/orders/${orderId}/status`, {
        status,
        reason: rejectReasons[orderId] || '',
      });
      showSuccess(`Order ${status} ho gaya!`);
      setRejectConfirmOrder(null);
      await loadOrders({ silent: true });
    } catch (err) {
      showError(err, 'Status update failed');
    } finally {
      setActionId('');
    }
  };

  const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

  return (
    <div className="container">
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <h2>Store Orders & Prescription Approval</h2>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => loadOrders()}>
            Refresh Now
          </button>
        </div>
        <p className="muted" style={{ marginTop: '0.25rem' }}>
          Auto-refresh har 30 seconds mein hota hai
          {lastRefreshed ? ` • Last updated: ${lastRefreshed.toLocaleTimeString()}` : ''}
        </p>

        <div className="form-group" style={{ maxWidth: 360, marginTop: '0.75rem' }}>
          <label htmlFor="so-store">Branch Chunein</label>
          <select
            id="so-store"
            value={selectedStoreId}
            onChange={(e) => setSelectedStoreId(e.target.value)}
          >
            {stores.map((s) => (
              <option key={s._id} value={s._id}>{s.name}</option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <CardSkeleton count={3} />
      ) : orders.length === 0 ? (
        <EmptyState
          title="Is branch par abhi koi online order nahi hai"
          description="Naye customer orders aane par yeh list har 30 seconds mein auto-update hogi."
        />
      ) : (
        orders.map((o) => {
          const isNew = newOrderIds.has(o._id);
          return (
            <div className={`card ${isNew ? 'new-order-highlight' : ''}`} key={o._id}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                  <strong>{o.orderNumber}</strong> — <span className="badge">{o.status}</span>{' '}
                  {isNew && <span className="badge badge-success">NEW</span>} | ₹{o.totalAmount}
                </div>
                <span className="muted">{new Date(o.createdAt).toLocaleString()}</span>
              </div>
              <div className="muted" style={{ marginTop: '0.25rem' }}>
                Customer: {o.customerId?.name} ({o.customerId?.phone})
              </div>
              {o.prescriptionId && (
                <div style={{ marginTop: '0.4rem' }}>
                  <a
                    href={`${apiBase}/prescriptions/${o.prescriptionId}/file`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View Private Prescription (Access Logged)
                  </a>
                </div>
              )}

              <div
                style={{
                  marginTop: '0.75rem',
                  display: 'flex',
                  gap: '0.5rem',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                }}
              >
                {o.status === 'PLACED' && ['Owner', 'Pharmacist'].includes(user?.role) && (
                  <>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={actionId === o._id}
                      onClick={() => handleStatus(o._id, 'APPROVED')}
                    >
                      {actionId === o._id ? 'Processing...' : 'Approve & Reserve Stock'}
                    </button>
                    <input
                      aria-label={`Rejection reason for ${o.orderNumber}`}
                      placeholder="Rejection reason..."
                      style={{
                        padding: '0.45rem',
                        borderRadius: 6,
                        border: '1px solid var(--border)',
                      }}
                      value={rejectReasons[o._id] || ''}
                      onChange={(e) =>
                        setRejectReasons({ ...rejectReasons, [o._id]: e.target.value })
                      }
                    />
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={actionId === o._id}
                      onClick={() => setRejectConfirmOrder(o)}
                    >
                      Reject
                    </button>
                  </>
                )}
                {o.status === 'APPROVED' && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={actionId === o._id}
                    onClick={() => handleStatus(o._id, 'PACKED')}
                  >
                    {actionId === o._id ? 'Updating...' : 'Mark Packed'}
                  </button>
                )}
                {o.status === 'PACKED' && ['Owner', 'Staff'].includes(user?.role) && (
                  deliveryPersons.length === 0 ? (
                    <div className="alert alert-error" style={{ marginBottom: 0, width: '100%' }}>
                      Is branch par koi Delivery partner assign nahi hai.{' '}
                      {user?.role === 'Owner' ? (
                        <Link to="/owner/staff">Staff Page se Delivery user add karein</Link>
                      ) : (
                        'Owner se is branch ke liye Delivery user assign karne ko kahein.'
                      )}
                    </div>
                  ) : (
                    <>
                      <select
                        aria-label={`Select delivery person for ${o.orderNumber}`}
                        style={{
                          padding: '0.45rem',
                          borderRadius: 6,
                          border: '1px solid var(--border)',
                        }}
                        value={selectedDelivery[o._id] || ''}
                        onChange={(e) =>
                          setSelectedDelivery({ ...selectedDelivery, [o._id]: e.target.value })
                        }
                      >
                        <option value="">-- Select Delivery Person --</option>
                        {deliveryPersons.map((dp) => (
                          <option key={dp._id} value={dp._id}>
                            {dp.name} ({dp.phone})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={!selectedDelivery[o._id] || actionId === o._id}
                        onClick={async () => {
                          setActionId(o._id);
                          try {
                            await api.post(
                              `/stores/${selectedStoreId}/orders/${o._id}/assign-delivery`,
                              { deliveryPersonId: selectedDelivery[o._id] }
                            );
                            showSuccess('Delivery person assigned & order OUT_FOR_DELIVERY!');
                            await loadOrders({ silent: true });
                          } catch (err) {
                            showError(err, 'Assign delivery failed');
                          } finally {
                            setActionId('');
                          }
                        }}
                      >
                        {actionId === o._id ? 'Assigning...' : 'Assign Delivery'}
                      </button>
                    </>
                  )
                )}
              </div>
            </div>
          );
        })
      )}

      <ConfirmDialog
        open={Boolean(rejectConfirmOrder)}
        title="Order Reject Karein?"
        message={`Kya aap order ${rejectConfirmOrder?.orderNumber} ko reject karna chahte hain?`}
        danger
        loading={Boolean(actionId)}
        onConfirm={() => handleStatus(rejectConfirmOrder._id, 'REJECTED')}
        onCancel={() => setRejectConfirmOrder(null)}
      />
    </div>
  );
}
