import { useEffect, useState } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

export default function BillingPage() {
  const { user } = useAuth();
  const [stores, setStores] = useState([]);
  const [selectedStoreId, setSelectedStoreId] = useState('');
  const [tab, setTab] = useState('billing');

  const [search, setSearch] = useState('');
  const [medicines, setMedicines] = useState([]);
  const [cart, setCart] = useState([]);

  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMode, setPaymentMode] = useState('CASH');
  const [prescriptionInfo, setPrescriptionInfo] = useState({
    prescriberName: '',
    prescriberAddress: '',
    patientName: '',
  });
  const [verifiedByPharmacistId, setVerifiedByPharmacistId] = useState('');

  const [lastInvoice, setLastInvoice] = useState(null);
  const [h1Rows, setH1Rows] = useState([]);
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

  useEffect(() => {
    const timer = setTimeout(() => {
      api
        .get(`/medicines?q=${encodeURIComponent(search)}&limit=20`)
        .then((res) => setMedicines(res.data.items || []))
        .catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [search]);

  const loadH1 = async () => {
    if (!selectedStoreId) return;
    try {
      const res = await api.get(`/stores/${selectedStoreId}/h1-register`);
      setH1Rows(res.data.items || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load H1 Register');
    }
  };

  useEffect(() => {
    if (tab === 'h1' && ['Owner', 'Pharmacist'].includes(user?.role)) {
      loadH1();
    }
  }, [tab, selectedStoreId]);

  const addToCart = (med) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.medicine._id === med._id);
      if (existing) {
        return prev.map((i) =>
          i.medicine._id === med._id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { medicine: med, quantity: 1 }];
    });
  };

  const updateQty = (medId, qty) => {
    const n = Number(qty);
    if (n <= 0) {
      setCart((prev) => prev.filter((i) => i.medicine._id !== medId));
      return;
    }
    setCart((prev) =>
      prev.map((i) => (i.medicine._id === medId ? { ...i, quantity: n } : i))
    );
  };

  const needsPrescription = cart.some(
    (i) => i.medicine.prescriptionRequired || ['H', 'H1', 'X'].includes(i.medicine.schedule)
  );

  const handleBill = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    try {
      const payload = {
        customerName,
        customerPhone,
        paymentMode,
        items: cart.map((i) => ({
          medicineId: i.medicine._id,
          quantity: i.quantity,
        })),
        ...(needsPrescription ? { prescriptionInfo } : {}),
        ...(needsPrescription && user?.role === 'Staff' && verifiedByPharmacistId
          ? { verifiedByPharmacistId }
          : {}),
      };
      const res = await api.post(`/stores/${selectedStoreId}/billing`, payload);
      setLastInvoice(res.data.invoice);
      setCart([]);
      setMessage(`Invoice ${res.data.invoice.invoiceNumber} created!`);
    } catch (err) {
      setError(err.response?.data?.message || 'Billing failed');
    }
  };

  return (
    <div className="container">
      <div className="card">
        <h2>Counter Billing & H1 Register</h2>
        <div className="form-group" style={{ maxWidth: 360, marginTop: '0.75rem' }}>
          <label>Branch Chunein (Select Store)</label>
          <select value={selectedStoreId} onChange={(e) => setSelectedStoreId(e.target.value)}>
            {stores.map((s) => (
              <option key={s._id} value={s._id}>{s.name}</option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button className={`btn ${tab === 'billing' ? '' : 'btn-outline'}`} onClick={() => setTab('billing')}>
            Counter Billing
          </button>
          {['Owner', 'Pharmacist'].includes(user?.role) && (
            <button className={`btn ${tab === 'h1' ? '' : 'btn-outline'}`} onClick={() => setTab('h1')}>
              H1 Register
            </button>
          )}
        </div>
      </div>

      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      {tab === 'billing' && (
        <div className="grid">
          <div className="card">
            <h3>Search / Scan Barcode</h3>
            <div className="form-group" style={{ marginTop: '0.5rem' }}>
              <input
                placeholder="Medicine naam, salt, ya barcode likhein..."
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
                  <strong>{m.name}</strong> {m.strength} <span className="badge">{m.schedule}</span>
                  <div className="muted">{m.salt} | GST {m.gstRate}%</div>
                </div>
                <button className="btn" type="button" onClick={() => addToCart(m)}>
                  + Add
                </button>
              </div>
            ))}
          </div>

          <div className="card">
            <h3>Billing Cart ({cart.length})</h3>
            <form onSubmit={handleBill}>
              {cart.map((i) => (
                <div
                  key={i.medicine._id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '0.4rem 0',
                    borderBottom: '1px solid var(--border)',
                  }}
                >
                  <span>{i.medicine.name}</span>
                  <input
                    type="number"
                    min="0"
                    style={{ width: 70 }}
                    value={i.quantity}
                    onChange={(e) => updateQty(i.medicine._id, e.target.value)}
                  />
                </div>
              ))}

              <div className="form-group" style={{ marginTop: '0.75rem' }}>
                <label>Customer Name</label>
                <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Customer Phone</label>
                <input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Payment Mode</label>
                <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)}>
                  <option value="CASH">CASH</option>
                  <option value="UPI">UPI</option>
                  <option value="CARD">CARD</option>
                </select>
              </div>

              {needsPrescription && (
                <div style={{ padding: '0.75rem', background: '#fff7ed', borderRadius: 8, marginBottom: '0.9rem' }}>
                  <strong>Schedule H/H1/X Prescription Required</strong>
                  <div className="form-group" style={{ marginTop: '0.5rem' }}>
                    <label>Prescriber (Doctor) Name</label>
                    <input
                      required
                      value={prescriptionInfo.prescriberName}
                      onChange={(e) => setPrescriptionInfo({ ...prescriptionInfo, prescriberName: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>Prescriber Address</label>
                    <input
                      required
                      value={prescriptionInfo.prescriberAddress}
                      onChange={(e) => setPrescriptionInfo({ ...prescriptionInfo, prescriberAddress: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>Patient Name</label>
                    <input
                      required
                      value={prescriptionInfo.patientName}
                      onChange={(e) => setPrescriptionInfo({ ...prescriptionInfo, patientName: e.target.value })}
                    />
                  </div>
                  {user?.role === 'Staff' && (
                    <div className="form-group">
                      <label>Verifying Pharmacist User ID</label>
                      <input
                        required
                        value={verifiedByPharmacistId}
                        onChange={(e) => setVerifiedByPharmacistId(e.target.value)}
                      />
                    </div>
                  )}
                </div>
              )}

              <button className="btn" type="submit" disabled={cart.length === 0} style={{ width: '100%' }}>
                Generate Invoice (FEFO)
              </button>
            </form>
          </div>
        </div>
      )}

      {lastInvoice && tab === 'billing' && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3>Tax Invoice: {lastInvoice.invoiceNumber}</h3>
            <button className="btn btn-outline" type="button" onClick={() => window.print()}>
              Print Invoice
            </button>
          </div>
          <p><strong>{lastInvoice.storeSnapshot?.name}</strong> — {lastInvoice.storeSnapshot?.address}</p>
          <p className="muted">
            DL No: {lastInvoice.storeSnapshot?.drugLicenceNo} | GSTIN: {lastInvoice.storeSnapshot?.gstin}
          </p>
          <hr style={{ margin: '0.75rem 0', borderColor: 'var(--border)' }} />
          {lastInvoice.items.map((it, idx) => (
            <div key={idx} style={{ padding: '0.3rem 0' }}>
              {it.medicineName} (Batch {it.batchNo}) × {it.quantity} — MRP ₹{it.mrp} | Taxable ₹{it.taxableAmount} | GST ({it.gstRate}%) ₹{it.gstAmount} | Total ₹{it.lineTotal}
            </div>
          ))}
          <p style={{ marginTop: '0.75rem', fontWeight: 700 }}>
            Taxable: ₹{lastInvoice.totalTaxable} | GST: ₹{lastInvoice.totalGst} | Grand Total: ₹{lastInvoice.grandTotal}
          </p>
        </div>
      )}

      {tab === 'h1' && (
        <div className="card">
          <h3>Schedule H1 Register (3+ Years Retention)</h3>
          {h1Rows.length === 0 ? (
            <p className="muted">Koi H1 entry abhi nahi hai.</p>
          ) : (
            h1Rows.map((r) => (
              <div key={r._id} style={{ padding: '0.5rem 0', borderBottom: '1px solid var(--border)' }}>
                <strong>{r.medicineName}</strong> (Batch {r.batchNo}, Qty {r.quantity}) — Patient: {r.patientName} | Dr. {r.prescriberName} ({r.prescriberAddress})
                <div className="muted">
                  Date: {new Date(r.dispensedAt).toLocaleDateString()} | Retain Until: {new Date(r.retainUntil).toLocaleDateString()}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
