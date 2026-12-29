import { useEffect, useState } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

export default function StoreOrdersPage() {
  const { user } = useAuth();
  const [stores, setStores] = useState([]);
  const [selectedStoreId, setSelectedStoreId] = useState('');
  const [orders, setOrders] = useState([]);
  const [rejectReasons, setRejectReasons] = useState({});
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/stores').then((res) => {
      const all = res.data.stores || [];
      const allowed =
        user?.role === 'Owner'
          ? all
          : all.filter((s) =>
              (user?.assignedStores || []).some((a) => (a._id || a) === s._id)
            );
      setStores(allowed);
      if (allowed.length > 0) setSelectedStoreId(allowed[0]._id);
    });
  }, [user]);

  const loadOrders = async () => {
    if (!selectedStoreId) return;
    const res = await api.get(`/stores/${selectedStoreId}/orders`);
    setOrders(res.data.items || []);
  };

  useEffect(() => {
    loadOrders().catch(() => {});
  }, [selectedStoreId]);

  const handleStatus = async (orderId, status) => {
    setMessage('');
    setError('');
    try {
      await api.patch(`/stores/${selectedStoreId}/orders/${orderId}/status`, {
        status,
        reason: rejectReasons[orderId] || '',
      });
      setMessage(`Order updated to ${status}`);
      await loadOrders();
    } catch (err) {
      setError(err.response?.data?.message || 'Status update failed');
    }
  };

  const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

  return (
    <div className="container">
      <div className="card">
        <h2>Store Orders & Prescription Approval</h2>
        <div className="form-group" style={{ maxWidth: 360, marginTop: '0.75rem' }}>
          <label>Branch</label>
          <select value={selectedStoreId} onChange={(e) => setSelectedStoreId(e.target.value)}>
            {stores.map((s) => (
              <option key={s._id} value={s._id}>{s.name}</option>
            ))}
          </select>
        </div>
      </div>

      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      {orders.map((o) => (
        <div className="card" key={o._id}>
          <strong>{o.orderNumber}</strong> — <span className="badge">{o.status}</span> | ₹{o.totalAmount}
          <div className="muted">Customer: {o.customerId?.name} ({o.customerId?.phone})</div>
          {o.prescriptionId && (
            <div style={{ marginTop: '0.4rem' }}>
              <a
                href={`${apiBase}/prescriptions/${o.prescriptionId}/file`}
                target="_blank"
                rel="noreferrer"
              >
                View Private Prescription (Logged)
              </a>
            </div>
          )}
          <div style={{ marginTop: '0.6rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            {o.status === 'PLACED' && ['Owner', 'Pharmacist'].includes(user?.role) && (
              <>
                <button className="btn" onClick={() => handleStatus(o._id, 'APPROVED')}>
                  Approve & Reserve Stock
                </button>
                <input
                  placeholder="Rejection reason..."
                  style={{ padding: '0.45rem', borderRadius: 6, border: '1px solid var(--border)' }}
                  value={rejectReasons[o._id] || ''}
                  onChange={(e) => setRejectReasons({ ...rejectReasons, [o._id]: e.target.value })}
                />
                <button className="btn btn-outline" onClick={() => handleStatus(o._id, 'REJECTED')}>
                  Reject
                </button>
              </>
            )}
            {o.status === 'APPROVED' && (
              <button className="btn" onClick={() => handleStatus(o._id, 'PACKED')}>
                Mark Packed
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
