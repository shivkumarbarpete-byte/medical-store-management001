import { useEffect, useState } from 'react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

export default function InventoryPage() {
  const { user } = useAuth();
  const [stores, setStores] = useState([]);
  const [selectedStoreId, setSelectedStoreId] = useState('');
  const [tab, setTab] = useState('alerts');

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
    gstRate: 12,
    schedule: 'NONE',
    reorderLevel: 10,
  });

  const [supForm, setSupForm] = useState({
    name: '',
    phone: '',
    gstin: '',
    drugLicenceNo: '',
    address: '',
  });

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

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const init = async () => {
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
      if (allowedStores.length > 0) {
        setSelectedStoreId(allowedStores[0]._id);
      }
      setTaxConfig(taxRes.data.config || { gstRates: [0, 5, 12, 18, 28], schedules: [] });
      setMedicines(medRes.data.items || []);
      setSuppliers(supRes.data.items || []);
    };
    init().catch((err) => setError(err.response?.data?.message || 'Failed to load inventory'));
  }, [user]);

  useEffect(() => {
    if (!selectedStoreId) return;
    api
      .get(`/stores/${selectedStoreId}/alerts`)
      .then((res) => setAlerts(res.data.alerts))
      .catch((err) => setError(err.response?.data?.message || 'Failed to load alerts'));
  }, [selectedStoreId]);

  const handleCreateMedicine = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    try {
      const payload = {
        ...medForm,
        gstRate: Number(medForm.gstRate),
        reorderLevel: Number(medForm.reorderLevel),
        ...(medForm.barcode ? { barcode: medForm.barcode } : {}),
      };
      await api.post('/medicines', payload);
      const medRes = await api.get('/medicines?limit=100');
      setMedicines(medRes.data.items || []);
      setMessage('Medicine added!');
      setMedForm({ ...medForm, name: '', salt: '', barcode: '' });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add medicine');
    }
  };

  const handleCreateSupplier = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    try {
      await api.post('/suppliers', supForm);
      const supRes = await api.get('/suppliers?limit=100');
      setSuppliers(supRes.data.items || []);
      setMessage('Supplier added!');
      setSupForm({ name: '', phone: '', gstin: '', drugLicenceNo: '', address: '' });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to add supplier');
    }
  };

  const handleCreatePurchase = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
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
      setMessage('Purchase saved! Stock & movement updated.');
      const alertsRes = await api.get(`/stores/${selectedStoreId}/alerts`);
      setAlerts(alertsRes.data.alerts);
    } catch (err) {
      setError(err.response?.data?.message || 'Purchase failed');
    }
  };

  return (
    <div className="container">
      <div className="card">
        <h2>Inventory & Purchase (Stock Management)</h2>
        <div className="form-group" style={{ maxWidth: 360, marginTop: '0.75rem' }}>
          <label>Branch Chunein (Select Store)</label>
          <select value={selectedStoreId} onChange={(e) => setSelectedStoreId(e.target.value)}>
            {stores.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button className={`btn ${tab === 'alerts' ? '' : 'btn-outline'}`} onClick={() => setTab('alerts')}>
            Alerts (Low Stock & Expiry)
          </button>
          <button className={`btn ${tab === 'purchase' ? '' : 'btn-outline'}`} onClick={() => setTab('purchase')}>
            Purchase Entry
          </button>
          <button className={`btn ${tab === 'medicines' ? '' : 'btn-outline'}`} onClick={() => setTab('medicines')}>
            Medicines ({medicines.length})
          </button>
          <button className={`btn ${tab === 'suppliers' ? '' : 'btn-outline'}`} onClick={() => setTab('suppliers')}>
            Suppliers ({suppliers.length})
          </button>
        </div>
      </div>

      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      {tab === 'alerts' && (
        <div className="grid">
          <div className="card">
            <h3>Expired ({alerts.expired.length})</h3>
            {alerts.expired.map((b) => (
              <p key={b._id} className="muted">
                {b.medicineId?.name} — Batch {b.batchNo} (Qty: {b.quantity})
              </p>
            ))}
          </div>
          <div className="card">
            <h3>Expiring in 30 / 60 / 90 Days</h3>
            <p className="muted">30 Days: {alerts.expiringIn30Days.length}</p>
            <p className="muted">60 Days: {alerts.expiringIn60Days.length}</p>
            <p className="muted">90 Days: {alerts.expiringIn90Days.length}</p>
          </div>
          <div className="card">
            <h3>Low Stock ({alerts.lowStock.length})</h3>
            {alerts.lowStock.map((m) => (
              <p key={m._id} className="muted">
                {m.name}: {m.availableStock} left (Reorder ≤ {m.reorderLevel})
              </p>
            ))}
          </div>
        </div>
      )}

      {tab === 'purchase' && (
        <div className="card">
          <h3>Nayi Purchase Entry</h3>
          <form onSubmit={handleCreatePurchase}>
            <div className="grid">
              <div className="form-group">
                <label>Supplier</label>
                <select required value={purchaseForm.supplierId} onChange={(e) => setPurchaseForm({ ...purchaseForm, supplierId: e.target.value })}>
                  <option value="">-- Select Supplier --</option>
                  {suppliers.map((s) => (
                    <option key={s._id} value={s._id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Supplier Invoice No.</label>
                <input required value={purchaseForm.invoiceNo} onChange={(e) => setPurchaseForm({ ...purchaseForm, invoiceNo: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Medicine</label>
                <select required value={purchaseForm.medicineId} onChange={(e) => setPurchaseForm({ ...purchaseForm, medicineId: e.target.value })}>
                  <option value="">-- Select Medicine --</option>
                  {medicines.map((m) => (
                    <option key={m._id} value={m._id}>{m.name} ({m.strength})</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Batch No.</label>
                <input required value={purchaseForm.batchNo} onChange={(e) => setPurchaseForm({ ...purchaseForm, batchNo: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Mfg Date</label>
                <input type="date" required value={purchaseForm.mfgDate} onChange={(e) => setPurchaseForm({ ...purchaseForm, mfgDate: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Expiry Date</label>
                <input type="date" required value={purchaseForm.expiryDate} onChange={(e) => setPurchaseForm({ ...purchaseForm, expiryDate: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Quantity</label>
                <input type="number" min="1" required value={purchaseForm.quantity} onChange={(e) => setPurchaseForm({ ...purchaseForm, quantity: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Purchase Price</label>
                <input type="number" step="0.01" min="0" required value={purchaseForm.purchasePrice} onChange={(e) => setPurchaseForm({ ...purchaseForm, purchasePrice: e.target.value })} />
              </div>
              <div className="form-group">
                <label>MRP</label>
                <input type="number" step="0.01" min="0" required value={purchaseForm.mrp} onChange={(e) => setPurchaseForm({ ...purchaseForm, mrp: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Paid Amount</label>
                <input type="number" step="0.01" min="0" value={purchaseForm.paidAmount} onChange={(e) => setPurchaseForm({ ...purchaseForm, paidAmount: e.target.value })} />
              </div>
            </div>
            <button className="btn" type="submit">Save Purchase</button>
          </form>
        </div>
      )}

      {tab === 'medicines' && (
        <div className="card">
          <h3>Add Medicine</h3>
          <form onSubmit={handleCreateMedicine}>
            <div className="grid">
              <div className="form-group"><label>Name</label><input required value={medForm.name} onChange={(e) => setMedForm({ ...medForm, name: e.target.value })} /></div>
              <div className="form-group"><label>Salt</label><input required value={medForm.salt} onChange={(e) => setMedForm({ ...medForm, salt: e.target.value })} /></div>
              <div className="form-group"><label>Manufacturer</label><input required value={medForm.manufacturer} onChange={(e) => setMedForm({ ...medForm, manufacturer: e.target.value })} /></div>
              <div className="form-group"><label>Form</label><input required value={medForm.form} onChange={(e) => setMedForm({ ...medForm, form: e.target.value })} /></div>
              <div className="form-group"><label>Strength</label><input value={medForm.strength} onChange={(e) => setMedForm({ ...medForm, strength: e.target.value })} /></div>
              <div className="form-group"><label>Barcode (Optional)</label><input value={medForm.barcode} onChange={(e) => setMedForm({ ...medForm, barcode: e.target.value })} /></div>
              <div className="form-group"><label>HSN Code</label><input required value={medForm.hsnCode} onChange={(e) => setMedForm({ ...medForm, hsnCode: e.target.value })} /></div>
              <div className="form-group">
                <label>GST Rate (%)</label>
                <select value={medForm.gstRate} onChange={(e) => setMedForm({ ...medForm, gstRate: e.target.value })}>
                  {taxConfig.gstRates.map((r) => (<option key={r} value={r}>{r}%</option>))}
                </select>
              </div>
              <div className="form-group">
                <label>Schedule</label>
                <select value={medForm.schedule} onChange={(e) => setMedForm({ ...medForm, schedule: e.target.value })}>
                  {taxConfig.schedules.map((s) => (<option key={s.code} value={s.code}>{s.label}</option>))}
                </select>
              </div>
              <div className="form-group"><label>Reorder Level</label><input type="number" min="0" value={medForm.reorderLevel} onChange={(e) => setMedForm({ ...medForm, reorderLevel: e.target.value })} /></div>
            </div>
            <button className="btn" type="submit">Add Medicine</button>
          </form>
        </div>
      )}

      {tab === 'suppliers' && (
        <div className="card">
          <h3>Add Supplier</h3>
          <form onSubmit={handleCreateSupplier}>
            <div className="grid">
              <div className="form-group"><label>Name</label><input required value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} /></div>
              <div className="form-group"><label>Phone</label><input required value={supForm.phone} onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })} /></div>
              <div className="form-group"><label>GSTIN</label><input value={supForm.gstin} onChange={(e) => setSupForm({ ...supForm, gstin: e.target.value })} /></div>
              <div className="form-group"><label>Drug Licence No.</label><input value={supForm.drugLicenceNo} onChange={(e) => setSupForm({ ...supForm, drugLicenceNo: e.target.value })} /></div>
            </div>
            <button className="btn" type="submit">Add Supplier</button>
          </form>
        </div>
      )}
    </div>
  );
}
