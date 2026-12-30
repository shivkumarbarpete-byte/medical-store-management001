import { useEffect, useState } from 'react';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';
import { CardSkeleton } from '../components/LoadingSkeleton';
import EmptyState from '../components/EmptyState';
import ConfirmDialog from '../components/ConfirmDialog';

export default function StoreSettingsPage() {
  const { showSuccess, showError } = useToast();
  const [stores, setStores] = useState([]);
  const [edits, setEdits] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState('');
  const [confirmStore, setConfirmStore] = useState(null);

  const loadStores = async () => {
    setLoading(true);
    try {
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
    } catch (err) {
      showError(err, 'Store details load nahi ho sake');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStores();
  }, []);

  const handleConfirmSave = async () => {
    if (!confirmStore) return;
    const storeId = confirmStore._id;
    const payload = edits[storeId];
    if (!payload.drugLicenceNo?.trim() || !payload.gstin?.trim() || !payload.timings?.trim()) {
      showError('Drug Licence No., GSTIN aur Timings khali nahi ho sakte.');
      setConfirmStore(null);
      return;
    }

    setSavingId(storeId);
    try {
      await api.patch(`/stores/${storeId}`, payload);
      showSuccess(`${confirmStore.name} ki settings save ho gayi!`);
      setConfirmStore(null);
      await loadStores();
    } catch (err) {
      showError(err, 'Store update failed');
    } finally {
      setSavingId('');
    }
  };

  return (
    <div className="container">
      <div className="card">
        <h2>Store Settings (Sirf Owner)</h2>
        <p className="muted">
          Drug Licence No., GSTIN, Timings aur Online Payment/Delivery toggles yahan se update karein.
        </p>
      </div>

      {loading ? (
        <CardSkeleton count={3} />
      ) : stores.length === 0 ? (
        <EmptyState title="Koi store nahi mila" description="Seed script run karke 3 stores add karein." />
      ) : (
        <div className="grid">
          {stores.map((s) => (
            <div className="card" key={s._id}>
              <h3>{s.name}</h3>
              <div className="form-group" style={{ marginTop: '0.6rem' }}>
                <label htmlFor={`dl-${s._id}`}>Drug Licence No.</label>
                <input
                  id={`dl-${s._id}`}
                  value={edits[s._id]?.drugLicenceNo || ''}
                  onChange={(e) =>
                    setEdits({ ...edits, [s._id]: { ...edits[s._id], drugLicenceNo: e.target.value } })
                  }
                />
              </div>
              <div className="form-group">
                <label htmlFor={`gst-${s._id}`}>GSTIN</label>
                <input
                  id={`gst-${s._id}`}
                  value={edits[s._id]?.gstin || ''}
                  onChange={(e) =>
                    setEdits({ ...edits, [s._id]: { ...edits[s._id], gstin: e.target.value } })
                  }
                />
              </div>
              <div className="form-group">
                <label htmlFor={`tm-${s._id}`}>Timings</label>
                <input
                  id={`tm-${s._id}`}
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
              <button
                className="btn"
                type="button"
                disabled={savingId === s._id}
                onClick={() => setConfirmStore(s)}
              >
                {savingId === s._id ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmStore)}
        title="Store Settings Update Karein?"
        message={`${confirmStore?.name} ke Licence No., GSTIN, ya Online toggles update karne ke baad naye bills/orders par turant asar padega.`}
        loading={Boolean(savingId)}
        onConfirm={handleConfirmSave}
        onCancel={() => setConfirmStore(null)}
      />
    </div>
  );
}
