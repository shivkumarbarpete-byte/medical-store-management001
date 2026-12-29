import { useEffect, useState } from 'react';
import api from '../api/axios';

export default function CustomerOrderPage() {
  const [stores, setStores] = useState([]);
  const [selectedStoreId, setSelectedStoreId] = useState('');
  const [search, setSearch] = useState('');
  const [medicines, setMedicines] = useState([]);
  const [cart, setCart] = useState([]);
  const [prescriptionId, setPrescriptionId] = useState('');
  const [uploading, setUploading] = useState(false);
  const [address, setAddress] = useState({ line1: '', pincode: '460001', phone: '' });
  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [myOrders, setMyOrders] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadMyOrders = async () => {
    const res = await api.get('/orders/my');
    setMyOrders(res.data.items || []);
  };

  useEffect(() => {
    api.get('/stores').then((res) => {
      const list = res.data.stores || [];
      setStores(list);
      if (list.length > 0) setSelectedStoreId(list[0]._id);
    });
    loadMyOrders().catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      api
        .get(`/medicines?q=${encodeURIComponent(search)}&limit=20`)
        .then((res) => setMedicines(res.data.items || []))
        .catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [search]);

  const selectedStore = stores.find((s) => s._id === selectedStoreId);
  const isRequestOnly =
    selectedStore && !selectedStore.onlinePaymentEnabled && !selectedStore.deliveryEnabled;

  const addToCart = (med) => {
    setCart((prev) => {
      const found = prev.find((i) => i.medicine._id === med._id);
      if (found) {
        return prev.map((i) =>
          i.medicine._id === med._id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { medicine: med, quantity: 1 }];
    });
  };

  const handleUploadRx = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !selectedStoreId) return;
    setUploading(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('storeId', selectedStoreId);
      fd.append('file', file);
      const res = await api.post('/prescriptions', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setPrescriptionId(res.data.prescription._id);
      setMessage('Parcha (Prescription) safely upload ho gaya!');
    } catch (err) {
      setError(err.response?.data?.message || 'Prescription upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    try {
      const res = await api.post('/orders', {
        storeId: selectedStoreId,
        prescriptionId: prescriptionId || null,
        paymentMethod,
        deliveryAddress: address,
        items: cart.map((i) => ({ medicineId: i.medicine._id, quantity: i.quantity })),
      });
      setMessage(`Order ${res.data.order.orderNumber} place ho gaya!`);
      setCart([]);
      setPrescriptionId('');
      await loadMyOrders();
    } catch (err) {
      setError(err.response?.data?.message || 'Order failed');
    }
  };

  const handleCancel = async (orderId) => {
    setError('');
    try {
      await api.post(`/orders/${orderId}/cancel`, { reason: 'Customer cancelled from app' });
      await loadMyOrders();
    } catch (err) {
      setError(err.response?.data?.message || 'Cancel failed');
    }
  };

  return (
    <div className="container">
      <div className="card">
        <h2>Dawai Order Karein (Online Order)</h2>
        <div className="form-group" style={{ maxWidth: 400, marginTop: '0.75rem' }}>
          <label>Medical Store Chunein (Select Branch)</label>
          <select value={selectedStoreId} onChange={(e) => setSelectedStoreId(e.target.value)}>
            {stores.map((s) => (
              <option key={s._id} value={s._id}>{s.name}</option>
            ))}
          </select>
        </div>
        {isRequestOnly && (
          <div className="alert alert-success">
            Is branch par abhi Online Payment aur Delivery OFF hai — aapka order <strong>Request-Only</strong> mode mein store par bheja jaayega.
          </div>
        )}
      </div>

      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <div className="grid">
        <div className="card">
          <h3>Dawai Khojein (Search Medicines)</h3>
          <div className="form-group" style={{ marginTop: '0.5rem' }}>
            <input
              placeholder="Dawai ka naam ya salt likhein..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {medicines.map((m) => (
            <div
              key={m._id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '0.5rem 0',
                borderBottom: '1px solid var(--border)',
              }}
            >
              <div>
                <strong>{m.name}</strong> <span className="badge">{m.schedule}</span>
                <div className="muted">{m.salt}</div>
              </div>
              {m.schedule === 'X' ? (
                <span className="badge">Store Only (X)</span>
              ) : (
                <button className="btn" type="button" onClick={() => addToCart(m)}>
                  + Jodein
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="card">
          <h3>Aapka Cart ({cart.length})</h3>
          <form onSubmit={handlePlaceOrder}>
            {cart.map((i) => (
              <div key={i.medicine._id} style={{ padding: '0.35rem 0' }}>
                {i.medicine.name} × {i.quantity}
              </div>
            ))}

            <div className="form-group" style={{ marginTop: '0.75rem' }}>
              <label>Doctor ka Parcha (Prescription Upload — JPEG/PNG/PDF, max 5MB)</label>
              <input type="file" accept=".jpg,.jpeg,.png,.pdf" onChange={handleUploadRx} disabled={uploading} />
              {prescriptionId && <small className="muted">Uploaded ID: {prescriptionId}</small>}
            </div>

            <div className="form-group">
              <label>Pata (Delivery Address)</label>
              <input
                value={address.line1}
                onChange={(e) => setAddress({ ...address, line1: e.target.value })}
                placeholder="Ghar / Mohalla, Betul"
              />
            </div>
            <div className="form-group">
              <label>Pincode</label>
              <input
                value={address.pincode}
                onChange={(e) => setAddress({ ...address, pincode: e.target.value })}
              />
            </div>
            {!isRequestOnly && (
              <div className="form-group">
                <label>Payment Mode</label>
                <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                  <option value="COD">Cash on Delivery (COD)</option>
                  {selectedStore?.onlinePaymentEnabled && <option value="ONLINE">Online Payment</option>}
                </select>
              </div>
            )}
            <button className="btn" type="submit" disabled={cart.length === 0} style={{ width: '100%' }}>
              Order Bhejein (Place Order)
            </button>
          </form>
        </div>
      </div>

      <div className="card">
        <h3>Mere Orders (Track Orders)</h3>
        {myOrders.map((o) => (
          <div key={o._id} style={{ padding: '0.6rem 0', borderBottom: '1px solid var(--border)' }}>
            <strong>{o.orderNumber}</strong> — <span className="badge">{o.status}</span> | ₹{o.totalAmount}
            {o.isRequestOnly && <span className="badge" style={{ marginLeft: 6 }}>Request-Only</span>}
            {o.rejectionReason && <div className="muted">Reason: {o.rejectionReason}</div>}
            {['PLACED', 'APPROVED'].includes(o.status) && (
              <div style={{ marginTop: '0.4rem' }}>
                <button className="btn btn-outline" type="button" onClick={() => handleCancel(o._id)}>
                  Cancel Karein
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
