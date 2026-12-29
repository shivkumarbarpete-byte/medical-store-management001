import { useEffect, useState } from 'react';
import api from '../api/axios';

export default function StaffManagementPage() {
  const [staff, setStaff] = useState([]);
  const [stores, setStores] = useState([]);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    role: 'Staff',
    assignedStores: [],
  });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadData = async () => {
    const [staffRes, storesRes] = await Promise.all([
      api.get('/users/staff'),
      api.get('/stores'),
    ]);
    setStaff(staffRes.data.items || []);
    setStores(storesRes.data.stores || []);
  };

  useEffect(() => {
    loadData().catch((err) => setError(err.response?.data?.message || 'Failed to load staff'));
  }, []);

  const toggleStore = (storeId) => {
    setForm((prev) => ({
      ...prev,
      assignedStores: prev.assignedStores.includes(storeId)
        ? prev.assignedStores.filter((id) => id !== storeId)
        : [...prev.assignedStores, storeId],
    }));
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    try {
      await api.post('/users/staff', form);
      setMessage('Staff account created!');
      setForm({ name: '', email: '', phone: '', password: '', role: 'Staff', assignedStores: [] });
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create staff');
    }
  };

  return (
    <div className="container">
      <div className="card">
        <h2>Staff Management (Owner Only)</h2>
        {message && <div className="alert alert-success">{message}</div>}
        {error && <div className="alert alert-error">{error}</div>}
        <form onSubmit={handleCreate}>
          <div className="grid">
            <div className="form-group">
              <label>Name</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="form-group">
              <label>Email</label>
              <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="form-group">
              <label>Phone (10 digits)</label>
              <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="form-group">
              <label>Password (min 8 chars)</label>
              <input type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </div>
            <div className="form-group">
              <label>Role</label>
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                <option value="Pharmacist">Pharmacist</option>
                <option value="Staff">Staff</option>
                <option value="Delivery">Delivery</option>
              </select>
            </div>
          </div>
          <div className="form-group">
            <label>Assign Branches (1 or more)</label>
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
              {stores.map((s) => (
                <label key={s._id} style={{ fontWeight: 400, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <input
                    type="checkbox"
                    style={{ width: 'auto' }}
                    checked={form.assignedStores.includes(s._id)}
                    onChange={() => toggleStore(s._id)}
                  />
                  {s.name}
                </label>
              ))}
            </div>
          </div>
          <button className="btn" type="submit">Create Staff Account</button>
        </form>
      </div>

      <div className="card">
        <h3>Existing Staff</h3>
        {staff.map((u) => (
          <div key={u._id} style={{ padding: '0.6rem 0', borderBottom: '1px solid var(--border)' }}>
            <strong>{u.name}</strong> ({u.email}) — <span className="badge">{u.role}</span>
            <div className="muted">
              Branches: {(u.assignedStores || []).map((s) => s.name).join(', ') || 'None'}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
