import { useEffect, useState } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { CardSkeleton } from '../components/LoadingSkeleton';
import EmptyState from '../components/EmptyState';

export default function InventoryPage() {
  const { user } = useAuth();
  const { showSuccess, showError } = useToast();

  const [stores, setStores] = useState([]);
  const [selectedStoreId, setSelectedStoreId] = useState('');
  const [tab, setTab] = useState('alerts');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [taxConfig, setTaxConfig] = useState({ gstRates: [0, 5, 12, 18, 28], schedules: [] });
  const [medicines, setMedicines] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [alerts, setAlerts] = useState({
    expired: [],
    expiringIn30Days: [],
    expiringIn60Days: [],
    expiringIn90Days: [],
    lowStock: [],
  });

  const [medForm, setMedForm] = useState({
    name: '',
    salt: '',
    manufacturer: '',
    form: 'Tablet',
    strength: '',
    barcode: '',
    hsnCode: '3004',
    gstRate: 5,
    schedule: 'NONE',
    reorderLevel: 10,
  });
  const [medErrors, setMedErrors] = useState({});

  const [supForm, setSupForm] = useState({
    name: '',
    phone: '',
    gstin: '',
    drugLicenceNo: '',
    address: '',
  });
  const [supErrors, setSupErrors] = useState({});

  const [purchaseForm, setPurchaseForm] = useState({
    supplierId: '',
    invoiceNo: '',
    invoiceDate: new Date().toISOString().slice(0, 10),
    paidAmount: 0,
    medicineId: '',
    batchNo: '',
    mfgDate: '',
    expiryDate: '',
    quantity: 10,
    purchasePrice: 0,
    mrp: 0,
  });
  const [purchaseErrors, setPurchaseErrors] = useState({});

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      try {
        const [storesRes, taxRes, medRes, supRes] = await Promise.all([
          api.get('/stores'),
          api.get('/settings/tax-schedules'),
          api.get('/medicines?limit=100'),
          api.get('/suppliers?limit=100'),
        ]);

        const allStores = storesRes.data.stores || [];
        const allowedStores =
          user?.role === 'Owner'
            ? allStores
            : allStores.filter((s) =>
                (user?.assignedStores || []).some((a) => (a._id || a) === s._id)
              );

        setStores(allowedStores);
        if (allowedStores.length > 0) setSelectedStoreId(allowedStores[0]._id);

        const cfg = taxRes.data.config || { gstRates: [0, 5, 12, 18, 28], schedules: [] };
        setTaxConfig(cfg);
        const rates = cfg.gstRates || [0, 5, 12, 18, 28];
        const defaultGst = rates.includes(5) ? 5 : rates[0] ?? 5;
        setMedForm((prev) => ({ ...prev, gstRate: defaultGst }));

        setMedicines(medRes.data.items || []);
        setSuppliers(supRes.data.items || []);
      } catch (err) {
        showError(err, 'Inventory load nahi ho saka');
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [user, showError]);

  useEffect(() => {
    if (!selectedStoreId) return;
    api
      .get(`/stores/${selectedStoreId}/alerts`)
      .then((res) => setAlerts(res.data.alerts))
      .catch((err) => showError(err, 'Alerts load nahi ho sake'));
  }, [selectedStoreId, showError]);

  const handleCreateMedicine = async (e) => {
    e.preventDefault();
    const errs = {};
    if (medForm.name.trim().length < 2) errs.name = 'Medicine naam kam se kam 2 letters ka ho';
    if (medForm.salt.trim().length < 2) errs.salt = 'Salt/composition likhein';
    if (medForm.manufacturer.trim().length < 2) errs.manufacturer = 'Manufacturer likhein';
    if (medForm.hsnCode.trim().length < 2) errs.hsnCode = 'HSN code likhein';
    setMedErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      const payload = {
        ...medForm,
        gstRate: Number(medForm.gstRate),
        reorderLevel: Number(medForm.reorderLevel),
        ...(medForm.barcode.trim() ? { barcode: medForm.barcode.trim() } : {}),
      };
      await api.post('/medicines', payload);
      const medRes = await api.get('/medicines?limit=100');
      setMedicines(medRes.data.items || []);
      showSuccess('Nayi medicine catalog mein add ho gayi!');
      setMedForm((p) => ({ ...p, name: '', salt: '', barcode: '' }));
      setMedErrors({});
    } catch (err) {
      const parsed = showError(err, 'Medicine add nahi ho saki');
      setMedErrors(parsed.fieldErrors);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateSupplier = async (e) => {
    e.preventDefault();
    const errs = {};
    if (supForm.name.trim().length < 2) errs.name = 'Supplier naam likhein';
    if (supForm.phone.trim().length < 10) errs.phone = '10-digit phone number likhein';
    setSupErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      await api.post('/suppliers', supForm);
      const supRes = await api.get('/suppliers?limit=100');
      setSuppliers(supRes.data.items || []);
      showSuccess('Naya supplier add ho gaya!');
      setSupForm({ name: '', phone: '', gstin: '', drugLicenceNo: '', address: '' });
      setSupErrors({});
    } catch (err) {
      const parsed = showError(err, 'Supplier add nahi ho saka');
      setSupErrors(parsed.fieldErrors);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreatePurchase = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!purchaseForm.supplierId) errs.supplierId = 'Supplier chunein';
    if (!purchaseForm.invoiceNo.trim()) errs.invoiceNo = 'Invoice number likhein';
    if (!purchaseForm.medicineId) errs.medicineId = 'Medicine chunein';
    if (!purchaseForm.batchNo.trim()) errs.batchNo = 'Batch number likhein';
    if (!purchaseForm.mfgDate) errs.mfgDate = 'Mfg date chunein';
    if (!purchaseForm.expiryDate) errs.expiryDate = 'Expiry date chunein';
    else if (purchaseForm.mfgDate && purchaseForm.expiryDate <= purchaseForm.mfgDate) {
      errs.expiryDate = 'Expiry date Mfg date ke baad ki honi chahiye';
    }
    setPurchaseErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      await api.post(`/stores/${selectedStoreId}/purchases`, {
        supplierId: purchaseForm.supplierId,
        invoiceNo: purchaseForm.invoiceNo,
        invoiceDate: purchaseForm.invoiceDate,
        paidAmount: Number(purchaseForm.paidAmount),
        items: [
          {
            medicineId: purchaseForm.medicineId,
            batchNo: purchaseForm.batchNo,
            mfgDate: purchaseForm.mfgDate,
            expiryDate: purchaseForm.expiryDate,
            quantity: Number(purchaseForm.quantity),
            purchasePrice: Number(purchaseForm.purchasePrice),
            mrp: Number(purchaseForm.mrp),
          },
        ],
      });
      showSuccess('Purchase save ho gayi! Stock aur ledger update ho gaye.');
      const alertsRes = await api.get(`/stores/${selectedStoreId}/alerts`);
      setAlerts(alertsRes.data.alerts);
      setPurchaseForm((p) => ({ ...p, invoiceNo: '', batchNo: '' }));
      setPurchaseErrors({});
    } catch (err) {
      const parsed = showError(err, 'Purchase save nahi ho saki');
      setPurchaseErrors(parsed.fieldErrors);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container">
      <div className="card">
        <h2>Inventory & Purchase (Stock Management)</h2>
        <div className="form-group" style={{ maxWidth: 360, marginTop: '0.75rem' }}>
          <label htmlFor="inv-store">Branch Chunein (Select Store)</label>
          <select
            id="inv-store"
            value={selectedStoreId}
            onChange={(e) => setSelectedStoreId(e.target.value)}
          >
            {stores.map((s) => (
              <option key={s._id} value={s._id}>{s.name}</option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className={`btn ${tab === 'alerts' ? '' : 'btn-outline'}`} onClick={() => setTab('alerts')}>
            Alerts (Low Stock & Expiry)
          </button>
          <button type="button" className={`btn ${tab === 'purchase' ? '' : 'btn-outline'}`} onClick={() => setTab('purchase')}>
            Purchase Entry
          </button>
          <button type="button" className={`btn ${tab === 'medicines' ? '' : 'btn-outline'}`} onClick={() => setTab('medicines')}>
            Medicines ({medicines.length})
          </button>
          <button type="button" className={`btn ${tab === 'suppliers' ? '' : 'btn-outline'}`} onClick={() => setTab('suppliers')}>
            Suppliers ({suppliers.length})
          </button>
        </div>
      </div>

      {loading ? (
        <CardSkeleton count={3} />
      ) : (
        <>
          {tab === 'alerts' && (
            <div className="grid">
              <div className="card">
                <h3>Expired ({alerts.expired.length})</h3>
                {alerts.expired.length === 0 ? (
                  <p className="muted">Koi expired batch stock mein nahi hai.</p>
                ) : (
                  alerts.expired.map((b) => (
                    <p key={b._id} className="muted">
                      {b.medicineId?.name} — Batch {b.batchNo} (Qty: {b.quantity})
                    </p>
                  ))
                )}
              </div>
              <div className="card">
                <h3>Expiring in 30 / 60 / 90 Days</h3>
                <p className="muted">30 Days: <strong>{alerts.expiringIn30Days.length}</strong></p>
                <p className="muted">60 Days: <strong>{alerts.expiringIn60Days.length}</strong></p>
                <p className="muted">90 Days: <strong>{alerts.expiringIn90Days.length}</strong></p>
              </div>
              <div className="card">
                <h3>Low Stock ({alerts.lowStock.length})</h3>
                {alerts.lowStock.length === 0 ? (
                  <p className="muted">Sabhi medicines sufficient stock mein hain.</p>
                ) : (
                  alerts.lowStock.map((m) => (
                    <p key={m._id} className="muted">
                      {m.name}: <strong>{m.availableStock}</strong> left (Reorder ≤ {m.reorderLevel})
                    </p>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'purchase' && (
            <div className="card">
              <h3>Nayi Purchase Entry</h3>
              {suppliers.length === 0 || medicines.length === 0 ? (
                <EmptyState
                  title="Purchase entry ke liye Supplier aur Medicine zaroori hai"
                  description="Pehle kam se kam ek Supplier aur ek Medicine add karein."
                  actionLabel={suppliers.length === 0 ? 'Supplier Add Karein' : 'Medicine Add Karein'}
                  onAction={() => setTab(suppliers.length === 0 ? 'suppliers' : 'medicines')}
                />
              ) : (
                <form onSubmit={handleCreatePurchase} noValidate>
                  <div className="grid">
                    <div className="form-group">
                      <label htmlFor="p-sup">Supplier</label>
                      <select
                        id="p-sup"
                        className={purchaseErrors.supplierId ? 'input-error' : ''}
                        value={purchaseForm.supplierId}
                        onChange={(e) => setPurchaseForm({ ...purchaseForm, supplierId: e.target.value })}
                      >
                        <option value="">-- Select Supplier --</option>
                        {suppliers.map((s) => (
                          <option key={s._id} value={s._id}>{s.name}</option>
                        ))}
                      </select>
                      {purchaseErrors.supplierId && <div className="field-error">{purchaseErrors.supplierId}</div>}
                    </div>
                    <div className="form-group">
                      <label htmlFor="p-inv">Supplier Invoice No.</label>
                      <input
                        id="p-inv"
                        className={purchaseErrors.invoiceNo ? 'input-error' : ''}
                        value={purchaseForm.invoiceNo}
                        onChange={(e) => setPurchaseForm({ ...purchaseForm, invoiceNo: e.target.value })}
                      />
                      {purchaseErrors.invoiceNo && <div className="field-error">{purchaseErrors.invoiceNo}</div>}
                    </div>
                    <div className="form-group">
                      <label htmlFor="p-med">Medicine</label>
                      <select
                        id="p-med"
                        className={purchaseErrors.medicineId ? 'input-error' : ''}
                        value={purchaseForm.medicineId}
                        onChange={(e) => setPurchaseForm({ ...purchaseForm, medicineId: e.target.value })}
                      >
                        <option value="">-- Select Medicine --</option>
                        {medicines.map((m) => (
                          <option key={m._id} value={m._id}>{m.name} ({m.strength})</option>
                        ))}
                      </select>
                      {purchaseErrors.medicineId && <div className="field-error">{purchaseErrors.medicineId}</div>}
                    </div>
                    <div className="form-group">
                      <label htmlFor="p-batch">Batch No.</label>
                      <input
                        id="p-batch"
                        className={purchaseErrors.batchNo ? 'input-error' : ''}
                        value={purchaseForm.batchNo}
                        onChange={(e) => setPurchaseForm({ ...purchaseForm, batchNo: e.target.value })}
                      />
                      {purchaseErrors.batchNo && <div className="field-error">{purchaseErrors.batchNo}</div>}
                    </div>
                    <div className="form-group">
                      <label htmlFor="p-mfg">Mfg Date</label>
                      <input
                        id="p-mfg"
                        type="date"
                        className={purchaseErrors.mfgDate ? 'input-error' : ''}
                        value={purchaseForm.mfgDate}
                        onChange={(e) => setPurchaseForm({ ...purchaseForm, mfgDate: e.target.value })}
                      />
                      {purchaseErrors.mfgDate && <div className="field-error">{purchaseErrors.mfgDate}</div>}
                    </div>
                    <div className="form-group">
                      <label htmlFor="p-exp">Expiry Date</label>
                      <input
                        id="p-exp"
                        type="date"
                        className={purchaseErrors.expiryDate ? 'input-error' : ''}
                        value={purchaseForm.expiryDate}
                        onChange={(e) => setPurchaseForm({ ...purchaseForm, expiryDate: e.target.value })}
                      />
                      {purchaseErrors.expiryDate && <div className="field-error">{purchaseErrors.expiryDate}</div>}
                    </div>
                    <div className="form-group">
                      <label htmlFor="p-qty">Quantity</label>
                      <input
                        id="p-qty"
                        type="number"
                        min="1"
                        value={purchaseForm.quantity}
                        onChange={(e) => setPurchaseForm({ ...purchaseForm, quantity: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="p-pp">Purchase Price (₹)</label>
                      <input
                        id="p-pp"
                        type="number"
                        step="0.01"
                        min="0"
                        value={purchaseForm.purchasePrice}
                        onChange={(e) => setPurchaseForm({ ...purchaseForm, purchasePrice: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="p-mrp">MRP (₹)</label>
                      <input
                        id="p-mrp"
                        type="number"
                        step="0.01"
                        min="0"
                        value={purchaseForm.mrp}
                        onChange={(e) => setPurchaseForm({ ...purchaseForm, mrp: e.target.value })}
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="p-paid">Paid Amount (₹)</label>
                      <input
                        id="p-paid"
                        type="number"
                        step="0.01"
                        min="0"
                        value={purchaseForm.paidAmount}
                        onChange={(e) => setPurchaseForm({ ...purchaseForm, paidAmount: e.target.value })}
                      />
                    </div>
                  </div>
                  <button className="btn" type="submit" disabled={submitting}>
                    {submitting ? 'Saving...' : 'Purchase Save Karein'}
                  </button>
                </form>
              )}
            </div>
          )}

          {tab === 'medicines' && (
            <div className="card">
              <h3>Nayi Medicine Add Karein</h3>
              <form onSubmit={handleCreateMedicine} noValidate>
                <div className="grid">
                  <div className="form-group">
                    <label htmlFor="m-name">Medicine Name</label>
                    <input
                      id="m-name"
                      className={medErrors.name ? 'input-error' : ''}
                      value={medForm.name}
                      onChange={(e) => setMedForm({ ...medForm, name: e.target.value })}
                    />
                    {medErrors.name && <div className="field-error">{medErrors.name}</div>}
                  </div>
                  <div className="form-group">
                    <label htmlFor="m-salt">Salt / Composition</label>
                    <input
                      id="m-salt"
                      className={medErrors.salt ? 'input-error' : ''}
                      value={medForm.salt}
                      onChange={(e) => setMedForm({ ...medForm, salt: e.target.value })}
                    />
                    {medErrors.salt && <div className="field-error">{medErrors.salt}</div>}
                  </div>
                  <div className="form-group">
                    <label htmlFor="m-mfg">Manufacturer</label>
                    <input
                      id="m-mfg"
                      className={medErrors.manufacturer ? 'input-error' : ''}
                      value={medForm.manufacturer}
                      onChange={(e) => setMedForm({ ...medForm, manufacturer: e.target.value })}
                    />
                    {medErrors.manufacturer && <div className="field-error">{medErrors.manufacturer}</div>}
                  </div>
                  <div className="form-group">
                    <label htmlFor="m-form">Form (Tablet/Syrup)</label>
                    <input
                      id="m-form"
                      value={medForm.form}
                      onChange={(e) => setMedForm({ ...medForm, form: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="m-str">Strength (e.g. 500mg)</label>
                    <input
                      id="m-str"
                      value={medForm.strength}
                      onChange={(e) => setMedForm({ ...medForm, strength: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="m-bc">Barcode (Optional)</label>
                    <input
                      id="m-bc"
                      value={medForm.barcode}
                      onChange={(e) => setMedForm({ ...medForm, barcode: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="m-hsn">HSN Code</label>
                    <input
                      id="m-hsn"
                      className={medErrors.hsnCode ? 'input-error' : ''}
                      value={medForm.hsnCode}
                      onChange={(e) => setMedForm({ ...medForm, hsnCode: e.target.value })}
                    />
                    {medErrors.hsnCode && <div className="field-error">{medErrors.hsnCode}</div>}
                  </div>
                  <div className="form-group">
                    <label htmlFor="m-gst">GST Rate (%)</label>
                    <select
                      id="m-gst"
                      value={medForm.gstRate}
                      onChange={(e) => setMedForm({ ...medForm, gstRate: Number(e.target.value) })}
                    >
                      {taxConfig.gstRates.map((r) => (
                        <option key={r} value={r}>{r}%</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label htmlFor="m-sch">Schedule</label>
                    <select
                      id="m-sch"
                      value={medForm.schedule}
                      onChange={(e) => setMedForm({ ...medForm, schedule: e.target.value })}
                    >
                      {taxConfig.schedules.map((s) => (
                        <option key={s.code} value={s.code}>{s.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label htmlFor="m-re">Reorder Level</label>
                    <input
                      id="m-re"
                      type="number"
                      min="0"
                      value={medForm.reorderLevel}
                      onChange={(e) => setMedForm({ ...medForm, reorderLevel: e.target.value })}
                    />
                  </div>
                </div>
                <button className="btn" type="submit" disabled={submitting}>
                  {submitting ? 'Adding...' : 'Medicine Add Karein'}
                </button>
              </form>
            </div>
          )}

          {tab === 'suppliers' && (
            <div className="card">
              <h3>Naya Supplier Add Karein</h3>
              <form onSubmit={handleCreateSupplier} noValidate>
                <div className="grid">
                  <div className="form-group">
                    <label htmlFor="s-name">Supplier Name</label>
                    <input
                      id="s-name"
                      className={supErrors.name ? 'input-error' : ''}
                      value={supForm.name}
                      onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
                    />
                    {supErrors.name && <div className="field-error">{supErrors.name}</div>}
                  </div>
                  <div className="form-group">
                    <label htmlFor="s-phone">Phone</label>
                    <input
                      id="s-phone"
                      className={supErrors.phone ? 'input-error' : ''}
                      value={supForm.phone}
                      onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })}
                    />
                    {supErrors.phone && <div className="field-error">{supErrors.phone}</div>}
                  </div>
                  <div className="form-group">
                    <label htmlFor="s-gst">GSTIN</label>
                    <input
                      id="s-gst"
                      value={supForm.gstin}
                      onChange={(e) => setSupForm({ ...supForm, gstin: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="s-dl">Drug Licence No.</label>
                    <input
                      id="s-dl"
                      value={supForm.drugLicenceNo}
                      onChange={(e) => setSupForm({ ...supForm, drugLicenceNo: e.target.value })}
                    />
                  </div>
                </div>
                <button className="btn" type="submit" disabled={submitting}>
                  {submitting ? 'Adding...' : 'Supplier Add Karein'}
                </button>
              </form>
            </div>
          )}
        </>
      )}
    </div>
  );
}
