import { useEffect, useState } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { CardSkeleton, Spinner } from '../components/LoadingSkeleton';
import EmptyState from '../components/EmptyState';

export default function BillingPage() {
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();

  const [stores, setStores] = useState([]);
  const [selectedStoreId, setSelectedStoreId] = useState('');
  const [tab, setTab] = useState('billing');

  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState(false);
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
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const [lastInvoice, setLastInvoice] = useState(null);
  const [h1Rows, setH1Rows] = useState([]);
  const [h1Loading, setH1Loading] = useState(false);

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

  useEffect(() => {
    if (tab !== 'h1' || !selectedStoreId || !['Owner', 'Pharmacist'].includes(user?.role)) return;
    setH1Loading(true);
    api
      .get(`/stores/${selectedStoreId}/h1-register`)
      .then((res) => setH1Rows(res.data.items || []))
      .catch((err) => showError(err, 'H1 Register load nahi ho saka'))
      .finally(() => setH1Loading(false));
  }, [tab, selectedStoreId, user?.role, showError]);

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
    const errs = {};
    if (needsPrescription) {
      if (!prescriptionInfo.prescriberName.trim()) errs.prescriberName = 'Doctor ka naam zaroori hai';
      if (!prescriptionInfo.prescriberAddress.trim()) errs.prescriberAddress = 'Doctor ka pata zaroori hai';
      if (!prescriptionInfo.patientName.trim()) errs.patientName = 'Patient ka naam zaroori hai';
      if (user?.role === 'Staff' && !verifiedByPharmacistId.trim()) {
        errs.verifiedByPharmacistId = 'Pharmacist User ID zaroori hai';
      }
    }
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      const payload = {
        customerName: customerName.trim() || 'Walk-in Customer',
        customerPhone: customerPhone.trim(),
        paymentMode,
        items: cart.map((i) => ({
          medicineId: i.medicine._id,
          quantity: i.quantity,
        })),
        ...(needsPrescription ? { prescriptionInfo } : {}),
        ...(needsPrescription && user?.role === 'Staff' && verifiedByPharmacistId.trim()
          ? { verifiedByPharmacistId: verifiedByPharmacistId.trim() }
          : {}),
      };
      const res = await api.post(`/stores/${selectedStoreId}/billing`, payload);
      setLastInvoice(res.data.invoice);
      setCart([]);
      setFieldErrors({});
      showSuccess(`Invoice ${res.data.invoice.invoiceNumber} ban gaya!`);
    } catch (err) {
      const parsed = showError(err, 'Billing failed');
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container">
      <div className="card">
        <h2>Counter Billing & H1 Register</h2>
        <div className="form-group" style={{ maxWidth: 360, marginTop: '0.75rem' }}>
          <label htmlFor="bill-store">Branch Chunein (Select Store)</label>
          <select
            id="bill-store"
            value={selectedStoreId}
            onChange={(e) => setSelectedStoreId(e.target.value)}
          >
            {stores.map((s) => (
              <option key={s._id} value={s._id}>{s.name}</option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn ${tab === 'billing' ? '' : 'btn-outline'}`}
            onClick={() => setTab('billing')}
          >
            Counter Billing
          </button>
          {['Owner', 'Pharmacist'].includes(user?.role) && (
            <button
              type="button"
              className={`btn ${tab === 'h1' ? '' : 'btn-outline'}`}
              onClick={() => setTab('h1')}
            >
              H1 Register
            </button>
          )}
        </div>
      </div>

      {tab === 'billing' && (
        <div className="grid">
          <div className="card">
            <h3>Search / Scan Barcode</h3>
            <div className="form-group" style={{ marginTop: '0.5rem' }}>
              <label htmlFor="bill-search">Medicine Naam, Salt ya Barcode</label>
              <input
                id="bill-search"
                placeholder="Search karein..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            {searching ? (
              <Spinner label="Dawai khoj rahe hain..." />
            ) : medicines.length === 0 ? (
              <EmptyState
                title="Koi medicine nahi mili"
                description="Alag naam/barcode search karein ya Inventory se nayi medicine add karein."
                actionLabel="Inventory Kholein"
                actionTo="/inventory"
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
                    <div className="muted">{m.salt} | GST {m.gstRate}%</div>
                  </div>
                  <button className="btn btn-sm" type="button" onClick={() => addToCart(m)}>
                    + Add
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="card">
            <h3>Billing Cart ({cart.length})</h3>
            {cart.length === 0 ? (
              <EmptyState
                title="Billing cart khali hai"
                description="Left panel se medicines + Add karein."
              />
            ) : (
              <form onSubmit={handleBill} noValidate>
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
                        aria-label={`Decrease ${i.medicine.name}`}
                        onClick={() => updateQty(i.medicine._id, i.quantity - 1)}
                      >
                        -
                      </button>
                      <span style={{ minWidth: 24, textAlign: 'center', fontWeight: 600 }}>
                        {i.quantity}
                      </span>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        aria-label={`Increase ${i.medicine.name}`}
                        onClick={() => updateQty(i.medicine._id, i.quantity + 1)}
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}

                <div className="form-group" style={{ marginTop: '0.75rem' }}>
                  <label htmlFor="c-name">Customer Name</label>
                  <input id="c-name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
                </div>
                <div className="form-group">
                  <label htmlFor="c-phone">Customer Phone</label>
                  <input id="c-phone" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
                </div>
                <div className="form-group">
                  <label htmlFor="c-pay">Payment Mode</label>
                  <select id="c-pay" value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)}>
                    <option value="CASH">CASH</option>
                    <option value="UPI">UPI</option>
                    <option value="CARD">CARD</option>
                  </select>
                </div>

                {needsPrescription && (
                  <div
                    style={{
                      padding: '0.75rem',
                      background: 'var(--warning-bg)',
                      border: '1px solid var(--warning-border)',
                      borderRadius: 8,
                      marginBottom: '0.9rem',
                    }}
                  >
                    <strong>Schedule H/H1/X Prescription Required</strong>
                    <div className="form-group" style={{ marginTop: '0.5rem' }}>
                      <label htmlFor="rx-doc">Prescriber (Doctor) Name</label>
                      <input
                        id="rx-doc"
                        className={fieldErrors.prescriberName ? 'input-error' : ''}
                        value={prescriptionInfo.prescriberName}
                        onChange={(e) =>
                          setPrescriptionInfo({ ...prescriptionInfo, prescriberName: e.target.value })
                        }
                      />
                      {fieldErrors.prescriberName && <div className="field-error">{fieldErrors.prescriberName}</div>}
                    </div>
                    <div className="form-group">
                      <label htmlFor="rx-addr">Prescriber Address</label>
                      <input
                        id="rx-addr"
                        className={fieldErrors.prescriberAddress ? 'input-error' : ''}
                        value={prescriptionInfo.prescriberAddress}
                        onChange={(e) =>
                          setPrescriptionInfo({ ...prescriptionInfo, prescriberAddress: e.target.value })
                        }
                      />
                      {fieldErrors.prescriberAddress && (
                        <div className="field-error">{fieldErrors.prescriberAddress}</div>
                      )}
                    </div>
                    <div className="form-group">
                      <label htmlFor="rx-pat">Patient Name</label>
                      <input
                        id="rx-pat"
                        className={fieldErrors.patientName ? 'input-error' : ''}
                        value={prescriptionInfo.patientName}
                        onChange={(e) =>
                          setPrescriptionInfo({ ...prescriptionInfo, patientName: e.target.value })
                        }
                      />
                      {fieldErrors.patientName && <div className="field-error">{fieldErrors.patientName}</div>}
                    </div>
                    {user?.role === 'Staff' && (
                      <div className="form-group">
                        <label htmlFor="rx-pharma">Verifying Pharmacist User ID</label>
                        <input
                          id="rx-pharma"
                          className={fieldErrors.verifiedByPharmacistId ? 'input-error' : ''}
                          value={verifiedByPharmacistId}
                          onChange={(e) => setVerifiedByPharmacistId(e.target.value)}
                        />
                        {fieldErrors.verifiedByPharmacistId && (
                          <div className="field-error">{fieldErrors.verifiedByPharmacistId}</div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <button className="btn" type="submit" disabled={submitting} style={{ width: '100%' }}>
                  {submitting ? 'Generating Invoice...' : 'Generate Invoice (FEFO)'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {lastInvoice && tab === 'billing' && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h3>Tax Invoice: {lastInvoice.invoiceNumber}</h3>
            <button className="btn btn-outline btn-sm" type="button" onClick={() => window.print()}>
              Print Invoice
            </button>
          </div>
          <p>
            <strong>{lastInvoice.storeSnapshot?.name}</strong> — {lastInvoice.storeSnapshot?.address}
          </p>
          <p className="muted">
            DL No: {lastInvoice.storeSnapshot?.drugLicenceNo} | GSTIN: {lastInvoice.storeSnapshot?.gstin}
          </p>
          <hr style={{ margin: '0.75rem 0', borderColor: 'var(--border)' }} />
          {lastInvoice.items.map((it, idx) => (
            <div key={idx} style={{ padding: '0.3rem 0' }}>
              {it.medicineName} (Batch {it.batchNo}) × {it.quantity} — MRP ₹{it.mrp} | Taxable ₹
              {it.taxableAmount} | GST ({it.gstRate}%) ₹{it.gstAmount} | Total ₹{it.lineTotal}
            </div>
          ))}
          <p style={{ marginTop: '0.75rem', fontWeight: 700 }}>
            Taxable: ₹{lastInvoice.totalTaxable} | GST: ₹{lastInvoice.totalGst} | Grand Total: ₹
            {lastInvoice.grandTotal}
          </p>
        </div>
      )}

      {tab === 'h1' && (
        <div className="card">
          <h3>Schedule H1 Register (3+ Years Retention)</h3>
          {h1Loading ? (
            <CardSkeleton count={2} />
          ) : h1Rows.length === 0 ? (
            <EmptyState
              title="Koi H1 entry abhi nahi hai"
              description="Jab Schedule H1 dawai counter se bill hogi, tab yahan record dikhega."
            />
          ) : (
            h1Rows.map((r) => (
              <div key={r._id} style={{ padding: '0.55rem 0', borderBottom: '1px solid var(--border)' }}>
                <strong>{r.medicineName}</strong> (Batch {r.batchNo}, Qty {r.quantity}) — Patient:{' '}
                {r.patientName} | Dr. {r.prescriberName} ({r.prescriberAddress})
                <div className="muted">
                  Date: {new Date(r.dispensedAt).toLocaleDateString()} | Retain Until:{' '}
                  {new Date(r.retainUntil).toLocaleDateString()}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
