import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';

export default function DashboardPage() {
  const { user } = useAuth();
  const [stores, setStores] = useState([]);

  useEffect(() => {
    api.get('/stores').then((res) => setStores(res.data.stores || [])).catch(() => {});
  }, []);

  return (
    <div className="container">
      <div className="card">
        <h2>Namaste, {user?.name}</h2>
        <p style={{ marginTop: '0.4rem' }}>
          Role: <span className="badge">{user?.role}</span>
        </p>
        {user?.assignedStores?.length > 0 && (
          <p className="muted" style={{ marginTop: '0.5rem' }}>
            Assigned Branches: {user.assignedStores.map((s) => s.name).join(', ')}
          </p>
        )}
        {user?.role === 'Owner' && (
          <div style={{ marginTop: '1rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <Link className="btn" to="/owner/staff">Staff Manage Karein</Link>
            <Link className="btn btn-outline" to="/owner/stores">Store Settings (Licence / GSTIN / Timings)</Link>
          </div>
        )}
      </div>

      <h3 style={{ margin: '1rem 0 0.75rem' }}>Hamari 3 Medical Branches (Betul, MP)</h3>
      <div className="grid">
        {stores.map((store) => (
          <div className="card" key={store._id}>
            <h3>{store.name}</h3>
            <p className="muted">{store.address?.line1}, {store.address?.city}</p>
            <p style={{ marginTop: '0.5rem' }}><strong>Timings:</strong> {store.timings}</p>
            <p><strong>Phone / WhatsApp:</strong> {store.phone}</p>
            <p className="muted" style={{ marginTop: '0.35rem' }}>
              Online Payment: {store.onlinePaymentEnabled ? 'ON' : 'OFF'} | Delivery: {store.deliveryEnabled ? 'ON' : 'OFF'}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
