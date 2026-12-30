import { useEffect, useState } from 'react';
import api from '../api/axios';

export default function DeliveryPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [otpInputs, setOtpInputs] = useState({});
  const [codInputs, setCodInputs] = useState({});
  const [submittingId, setSubmittingId] = useState('');
  const [lastRefreshed, setLastRefreshed] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadDeliveries = async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get('/deliveries/my');
      setOrders(res.data.items || []);
      setLastRefreshed(new Date());
    } catch (err) {
      if (!silent) setError(err.response?.data?.message || 'Deliveries load nahi ho sake');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadDeliveries();
    const timer = setInterval(() => {
      loadDeliveries({ silent: true });
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  const handleConfirm = async (order) => {
    setMessage('');
    setError('');
    setSubmittingId(order._id);
    try {
      const payload = {
        otp: (otpInputs[order._id] || '').trim(),
        ...(order.paymentMethod === 'COD'
          ? { codCollectedAmount: Number(codInputs[order._id] ?? order.totalAmount) }
          : {}),
      };
      await api.post(`/deliveries/${order._id}/confirm`, payload);
      setMessage(`Order ${order.orderNumber} delivered!`);
      await loadDeliveries({ silent: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Delivery confirm failed');
    } finally {
      setSubmittingId('');
    }
  };

  return (
    <div className="container">
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <h2>Meri Deliveries (Assigned Orders)</h2>
          <button type="button" className="btn btn-outline" onClick={() => loadDeliveries()}>
            Refresh Now
          </button>
        </div>
        <p className="muted" style={{ marginTop: '0.25rem' }}>
          Auto-refresh har 30 seconds mein hota hai
          {lastRefreshed ? ` • Last updated: ${lastRefreshed.toLocaleTimeString()}` : ''}
        </p>
      </div>

      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      {loading ? (
        <div className="card">Loading deliveries...</div>
      ) : orders.length === 0 ? (
        <div className="card">
          <p className="muted">Abhi aapko koi delivery assign nahi hui hai.</p>
        </div>
      ) : (
        orders.map((o) => (
          <div className="card" key={o._id}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div>
                <strong>{o.orderNumber}</strong> — <span className="badge">{o.status}</span> | ₹{o.totalAmount} ({o.paymentMethod})
              </div>
              <span className="muted">{o.storeId?.name}</span>
            </div>

            <div style={{ marginTop: '0.6rem' }}>
              <p>
                <strong>Customer:</strong> {o.customerId?.name || 'Customer'} |{' '}
                <strong>Phone:</strong> {o.deliveryAddress?.phone || o.customerId?.phone || 'N/A'}
              </p>
              <p>
                <strong>Address:</strong> {o.deliveryAddress?.line1 || 'N/A'},{' '}
                {o.deliveryAddress?.city || 'Betul'} - {o.deliveryAddress?.pincode || ''}
              </p>
            </div>

            {o.status === 'OUT_FOR_DELIVERY' && (
              <div
                style={{
                  marginTop: '0.85rem',
                  display: 'flex',
                  gap: '0.6rem',
                  flexWrap: 'wrap',
                  alignItems: 'flex-end',
                }}
              >
                <div className="form-group" style={{ marginBottom: 0, minWidth: 160 }}>
                  <label htmlFor={`otp-${o._id}`}>Customer Delivery OTP (6 digits)</label>
                  <input
                    id={`otp-${o._id}`}
                    maxLength={6}
                    placeholder="6-digit OTP"
                    value={otpInputs[o._id] || ''}
                    onChange={(e) => setOtpInputs({ ...otpInputs, [o._id]: e.target.value })}
                  />
                </div>
                {o.paymentMethod === 'COD' && (
                  <div className="form-group" style={{ marginBottom: 0, minWidth: 160 }}>
                    <label htmlFor={`cod-${o._id}`}>COD Collected (₹)</label>
                    <input
                      id={`cod-${o._id}`}
                      type="number"
                      min="0"
                      step="0.01"
                      value={codInputs[o._id] ?? o.totalAmount}
                      onChange={(e) => setCodInputs({ ...codInputs, [o._id]: e.target.value })}
                    />
                  </div>
                )}
                <button
                  type="button"
                  className="btn"
                  disabled={submittingId === o._id}
                  onClick={() => handleConfirm(o)}
                >
                  {submittingId === o._id ? 'Verifying...' : 'Confirm Delivery'}
                </button>
              </div>
            )}

            {o.status === 'DELIVERED' && (
              <p className="muted" style={{ marginTop: '0.5rem' }}>
                Delivered: {o.deliveredAt ? new Date(o.deliveredAt).toLocaleString() : 'Yes'}
                {o.codCollectedAmount != null ? ` | COD Collected: ₹${o.codCollectedAmount}` : ''}
              </p>
            )}
          </div>
        ))
      )}
    </div>
  );
}
