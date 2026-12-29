import { useEffect, useState } from 'react';
import api from '../api/axios';

export default function StoreSettingsPage() {
  const [stores, setStores] = useState([]);
  const [edits, setEdits] = useState({});
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadStores = async () => {
    const res = await api.get('/stores');
    const list = res.data.stores || [];
    const detailed = await Promise.all(list.map((s) => api.get(`/stores/${s._id}`)));
    const fullStores = detailed.map((r) => r.data.store);
    setStores(fullStores);
    const map = {};
    fullStores.forEach((s) => {
      map[s._id] = {
        drugLicenceNo: s.drugLicenceNo,
        gstin: s.gstin,
        timings: s.timings,
        onlinePaymentEnabled: s.onlinePaymentEnabled,
        deliveryEnabled: s.deliveryEnabled,
      };
    });
    setEdits(map);
  };

  useEffect(() => {
    loadStores().catch((err) => setError(err.response?.data?.message || 'Failed to load stores'));
  }, []);

  const handleSave = async (storeId) => {
    setMessage('');
    setError('');
    try {
      await api.patch(`/stores/${storeId}`, edits[storeId]);
      setMessage('Store settings updated!');
      await loadStores();
    } catch (err) {
      setError(err.response?.data?.message || 'Update failed');
    }
  };

  return (
    <div className="container">
      <h2>Store Settings (Owner Only)</h2>
      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}
      <div className="grid">
        {stores.map((s) => (
          <div className="card" key={s._id}>
            <h3>{s.name}</h3>
            <div className="form-group">
              <label>Drug Licence No.</label>
              <input
                value={edits[s._id]?.drugLicenceNo || ''}
                onChange={(e) =>
                  setEdits({ ...edits, [s._id]: { ...edits[s._id], drugLicenceNo: e.target.value } })
                }
              />
            </div>
            <div className="form-group">
              <label>GSTIN</label>
              <input
                value={edits[s._id]?.gstin || ''}
                onChange={(e) =>
                  setEdits({ ...edits, [s._id]: { ...edits[s._id], gstin: e.target.value } })
                }
              />
            </div>
            <div className="form-group">
              <label>Timings</label>
              <input
                value={edits[s._id]?.timings || ''}
                onChange={(e) =>
                  setEdits({ ...edits, [s._id]: { ...edits[s._id], timings: e.target.value } })
                }
              />
            </div>
            <div className="form-group">
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <input
                  type="checkbox"
                  style={{ width: 'auto' }}
                  checked={!!edits[s._id]?.onlinePaymentEnabled}
                  onChange={(e) =>
                    setEdits({
                      ...edits,
                      [s._id]: { ...edits[s._id], onlinePaymentEnabled: e.target.checked },
                    })
                  }
                />
                Online Payment Enabled
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <input
                  type="checkbox"
                  style={{ width: 'auto' }}
                  checked={!!edits[s._id]?.deliveryEnabled}
                  onChange={(e) =>
                    setEdits({
                      ...edits,
                      [s._id]: { ...edits[s._id], deliveryEnabled: e.target.checked },
                    })
                  }
                />
                Delivery Enabled
              </label>
            </div>
            <button className="btn" type="button" onClick={() => handleSave(s._id)}>
              Save Changes
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
