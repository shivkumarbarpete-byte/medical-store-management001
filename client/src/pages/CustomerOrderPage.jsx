import { useEffect, useState } from 'react';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';
import { CardSkeleton, Spinner } from '../components/LoadingSkeleton';
import EmptyState from '../components/EmptyState';
import ConfirmDialog from '../components/ConfirmDialog';

const TRACK_STEPS = ['PLACED', 'APPROVED', 'PACKED', 'OUT_FOR_DELIVERY', 'DELIVERED'];

function OrderTimeline({ status }) {
  if (status === 'REJECTED' || status === 'CANCELLED' || status === 'REFUNDED') {
    return (
      <div className="timeline">
        <span className="timeline-step done">PLACED</span>
        <span>→</span>
        <span className="timeline-step cancelled">{status}</span>
      </div>
    );
  }
  const activeIdx = TRACK_STEPS.indexOf(status);
  return (
    <div className="timeline" aria-label={`Order status ${status}`}>
      {TRACK_STEPS.map((step, idx) => {
        const cls =
          idx < activeIdx ? 'done' : idx === activeIdx ? 'current' : '';
        return (
          <span key={step} className={`timeline-step ${cls}`}>
            {idx < activeIdx ? '✓ ' : ''}
            {step.replace(/_/g, ' ')}
          </span>
        );
      })}
    </div>
  );
}

export default function CustomerOrderPage() {
  const { showSuccess, showError } = useToast();
  const [stores, setStores] = useState([]);
  const [selectedStoreId, setSelectedStoreId] = useState('');
  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState(false);
  const [medicines, setMedicines] = useState([]);
  const [cart, setCart] = useState([]);
  const [prescriptionId, setPrescriptionId] = useState('');
  const [uploading, setUploading] = useState(false);
  const [address, setAddress] = useState({ line1: '', pincode: '460001', phone: '' });
  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [myOrders, setMyOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [lastPlacedOrder, setLastPlacedOrder] = useState(null);
  const [confirmPlaceOpen, setConfirmPlaceOpen] = useState(false);
  const [cancelTargetId, setCancelTargetId] = useState('');

  const loadMyOrders = async () => {
    setOrdersLoading(true);
    try {
      const res = await api.get('/orders/my');
      setMyOrders(res.data.items || []);
    } catch (err) {
      showError(err, 'Orders load nahi ho sake');
    } finally {
      setOrdersLoading(false);
    }
  };

  useEffect(() => {
    api
      .get('/stores')
      .then((res) => {
        const list = res.data.stores || [];
        setStores(list);
        if (list.length > 0) setSelectedStoreId(list[0]._id);
      })
      .catch((err) => showError(err));
    loadMyOrders();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearching(true);
      api
        .get(`/medicines?q=${encodeURIComponent(search)}&limit=20`)
        .then((res) => setMedicines(res.data.items || []))
        .catch(() => {})
        .finally(() => setSearching(false));
    }, 220);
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
    showSuccess(`${med.name} cart mein joda gaya`);
  };

  const updateCartQty = (medId, qty) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((i) => i.medicine._id !== medId));
      return;
    }
    setCart((prev) =>
      prev.map((i) => (i.medicine._id === medId ? { ...i, quantity: qty } : i))
    );
  };

  const totalUnits = cart.reduce((sum, i) => sum + i.quantity, 0);

  const handleUploadRx = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !selectedStoreId) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('storeId', selectedStoreId);
      fd.append('file', file);
      const res = await api.post('/prescriptions', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setPrescriptionId(res.data.prescription._id);
      showSuccess('Parcha (Prescription) safely upload ho gaya!');
    } catch (err) {
      showError(err, 'Prescription upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handlePlaceOrderConfirm = async () => {
    setSubmitting(true);
    try {
      const res = await api.post('/orders', {
        storeId: selectedStoreId,
        prescriptionId: prescriptionId || null,
        paymentMethod,
        deliveryAddress: address,
        items: cart.map((i) => ({ medicineId: i.medicine._id, quantity: i.quantity })),
      });
      const ord = res.data.order;
      setLastPlacedOrder(ord);
      showSuccess(`Order ${ord.orderNumber} place ho gaya!`);
      setCart([]);
      setPrescriptionId('');
      setConfirmPlaceOpen(false);
      await loadMyOrders();
    } catch (err) {
      showError(err, 'Order place nahi ho saka');
      setConfirmPlaceOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTargetId) return;
    setSubmitting(true);
    try {
      await api.post(`/orders/${cancelTargetId}/cancel`, { reason: 'Customer cancelled from app' });
      showSuccess('Order cancel ho gaya.');
      setCancelTargetId('');
      await loadMyOrders();
    } catch (err) {
      showError(err, 'Cancel failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container">
      <div className="card">
        <h2>Dawai Order Karein (Online Order)</h2>
        <div className="form-group" style={{ maxWidth: 420, marginTop: '0.75rem' }}>
          <label htmlFor="ord-store">Medical Store Chunein (Select Branch)</label>
          <select
            id="ord-store"
            value={selectedStoreId}
            onChange={(e) => setSelectedStoreId(e.target.value)}
          >
            {stores.map((s) => (
              <option key={s._id} value={s._id}>{s.name}</option>
            ))}
          </select>
        </div>
        {isRequestOnly && (
          <div className="alert alert-success">
            Is branch par abhi Online Payment aur Delivery OFF hai — aapka order{' '}
            <strong>Request-Only</strong> mode mein store par bheja jaayega.
          </div>
        )}
      </div>

      {lastPlacedOrder && (
        <div className="alert alert-success" role="status">
          <strong>Order Confirm!</strong> Order Number: <strong>{lastPlacedOrder.orderNumber}</strong>{' '}
          (ID: <code>{lastPlacedOrder._id}</code>) | Total: ₹{lastPlacedOrder.totalAmount}
        </div>
      )}

      <div className="grid">
        <div className="card">
          <h3>Dawai Khojein (Search Medicines)</h3>
          <div className="form-group" style={{ marginTop: '0.5rem' }}>
            <label htmlFor="ord-search">Medicine Naam ya Salt</label>
            <input
              id="ord-search"
              placeholder="Dawai ka naam ya salt likhein..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {searching ? (
            <Spinner label="Dawai khoj rahe hain..." />
          ) : medicines.length === 0 ? (
            <EmptyState
              title="Koi medicine nahi mili"
              description="Kisi aur naam ya salt se khojein."
              actionLabel="Search Clear Karein"
              onAction={() => setSearch('')}
            />
          ) : (
            medicines.map((m) => (
              <div
                key={m._id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '0.55rem 0',
                  borderBottom: '1px solid var(--border)',
                  gap: '0.5rem',
                }}
              >
                <div>
                  <strong>{m.name}</strong> {m.strength} <span className="badge">{m.schedule}</span>
                  <div className="muted">
                    {m.salt} {m.prescriptionRequired ? '• Parcha Zaroori' : ''}
                  </div>
                </div>
                {m.schedule === 'X' ? (
                  <span className="badge badge-danger">Store Only (X)</span>
                ) : (
                  <button className="btn btn-sm" type="button" onClick={() => addToCart(m)}>
                    + Jodein
                  </button>
                )}
              </div>
            ))
          )}
        </div>

        <div className="card">
          <h3>Aapka Cart ({cart.length} items, {totalUnits} units)</h3>
          {cart.length === 0 ? (
            <EmptyState
              title="Aapka cart khali hai"
              description="Left list se apni zaroori dawaiyan + Jodein."
            />
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setConfirmPlaceOpen(true);
              }}
            >
              {cart.map((i) => (
                <div
                  key={i.medicine._id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '0.45rem 0',
                    borderBottom: '1px solid var(--border)',
                    gap: '0.5rem',
                  }}
                >
                  <span>{i.medicine.name}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => updateCartQty(i.medicine._id, i.quantity - 1)}
                    >
                      -
                    </button>
                    <span style={{ minWidth: 22, textAlign: 'center', fontWeight: 600 }}>
                      {i.quantity}
                    </span>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => updateCartQty(i.medicine._id, i.quantity + 1)}
                    >
                      +
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => updateCartQty(i.medicine._id, 0)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
              <p className="muted" style={{ marginTop: '0.5rem' }}>
                Note: Final MRP aur total store ke batch ke hisaab se server par calculate hoga.
              </p>

              <div className="form-group" style={{ marginTop: '0.75rem' }}>
                <label htmlFor="ord-rx">
                  Doctor ka Parcha (Prescription Upload — JPEG/PNG/PDF, max 5MB)
                </label>
                <input
                  id="ord-rx"
                  type="file"
                  accept=".jpg,.jpeg,.png,.pdf"
                  onChange={handleUploadRx}
                  disabled={uploading}
                />
                {uploading && <Spinner label="Parcha upload ho raha hai..." />}
                {prescriptionId && (
                  <small className="muted">Uploaded Prescription ID: {prescriptionId}</small>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="ord-addr">Pata (Delivery Address)</label>
                <input
                  id="ord-addr"
                  value={address.line1}
                  onChange={(e) => setAddress({ ...address, line1: e.target.value })}
                  placeholder="Ghar / Mohalla, Betul"
                />
              </div>
              <div className="form-group">
                <label htmlFor="ord-pin">Pincode</label>
                <input
                  id="ord-pin"
                  value={address.pincode}
                  onChange={(e) => setAddress({ ...address, pincode: e.target.value })}
                />
              </div>
              {!isRequestOnly && (
                <div className="form-group">
                  <label htmlFor="ord-pay">Payment Mode</label>
                  <select
                    id="ord-pay"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                  >
                    <option value="COD">Cash on Delivery (COD)</option>
                  </select>
                </div>
              )}
              <button className="btn" type="submit" disabled={submitting || uploading} style={{ width: '100%' }}>
                {submitting ? 'Placing Order...' : 'Order Confirm Karein'}
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="card">
        <h3>Mere Orders (Track Orders)</h3>
        {ordersLoading ? (
          <CardSkeleton count={2} />
        ) : myOrders.length === 0 ? (
          <EmptyState
            title="Abhi tak aapne koi order nahi kiya hai"
            description="Upar se dawai chunein aur apna pehla order bhejein."
          />
        ) : (
          myOrders.map((o) => (
            <div key={o._id} style={{ padding: '0.85rem 0', borderBottom: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                  <strong>{o.orderNumber}</strong> — ₹{o.totalAmount}{' '}
                  {o.isRequestOnly && <span className="badge">Request-Only</span>}
                </div>
                <span className="muted">{new Date(o.createdAt).toLocaleString()}</span>
              </div>
              <OrderTimeline status={o.status} />
              {o.status === 'OUT_FOR_DELIVERY' && o.deliveryOtp && (
                <div className="alert alert-success" style={{ marginTop: '0.5rem', marginBottom: '0.35rem' }}>
                  <strong>Delivery OTP:</strong> <code>{o.deliveryOtp}</code>
                  {o.deliveryPersonId?.name && (
                    <span> — Delivery Boy: {o.deliveryPersonId.name} ({o.deliveryPersonId.phone})</span>
                  )}
                </div>
              )}
              {o.rejectionReason && <div className="field-error">Reason: {o.rejectionReason}</div>}
              {['PLACED', 'APPROVED'].includes(o.status) && (
                <div style={{ marginTop: '0.5rem' }}>
                  <button
                    className="btn btn-outline btn-sm"
                    type="button"
                    onClick={() => setCancelTargetId(o._id)}
                  >
                    Cancel Karein
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <ConfirmDialog
        open={confirmPlaceOpen}
        title="Order Place Karein?"
        message={`Kya aap ${cart.length} medicine(s) (${totalUnits} units) ka order ${
          selectedStore?.name || 'store'
        } par bhejna chahte hain?`}
        loading={submitting}
        onConfirm={handlePlaceOrderConfirm}
        onCancel={() => setConfirmPlaceOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(cancelTargetId)}
        title="Order Cancel Karein?"
        message="Kya aap sach mein yeh order cancel karna chahte hain?"
        danger
        loading={submitting}
        onConfirm={handleConfirmCancel}
        onCancel={() => setCancelTargetId('')}
      />
    </div>
  );
}
