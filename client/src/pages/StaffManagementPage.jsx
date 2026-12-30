import { useEffect, useState } from 'react';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';
import { CardSkeleton } from '../components/LoadingSkeleton';
import EmptyState from '../components/EmptyState';
import ConfirmDialog from '../components/ConfirmDialog';

export default function StaffManagementPage() {
  const { showSuccess, showError } = useToast();
  const [staff, setStaff] = useState([]);
  const [stores, setStores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState(null);

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    role: 'Staff',
    assignedStores: [],
  });
  const [fieldErrors, setFieldErrors] = useState({});

  const loadData = async () => {
    setLoading(true);
    try {
      const [staffRes, storesRes] = await Promise.all([
        api.get('/users/staff'),
        api.get('/stores'),
      ]);
      setStaff(staffRes.data.items || []);
      setStores(storesRes.data.stores || []);
    } catch (err) {
      showError(err, 'Staff list load nahi ho saki');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const toggleStore = (storeId) => {
    setForm((prev) => ({
      ...prev,
      assignedStores: prev.assignedStores.includes(storeId)
        ? prev.assignedStores.filter((id) => id !== storeId)
        : [...prev.assignedStores, storeId],
    }));
    setFieldErrors((p) => ({ ...p, assignedStores: '' }));
  };

  const validate = () => {
    const errs = {};
    if (form.name.trim().length < 2) errs.name = 'Naam kam se kam 2 letters ka ho';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errs.email = 'Sahi email likhein';
    if (!/^[6-9]\d{9}$/.test(form.phone.trim())) errs.phone = '10-digit Indian mobile number likhein';
    if (form.password.length < 8) errs.password = 'Password kam se kam 8 characters ka ho';
    if (form.assignedStores.length === 0) errs.assignedStores = 'Kam se kam 1 branch select karein';
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    try {
      await api.post('/users/staff', {
        ...form,
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
      });
      showSuccess('Naya staff account ban gaya!');
      setForm({ name: '', email: '', phone: '', password: '', role: 'Staff', assignedStores: [] });
      setFieldErrors({});
      await loadData();
    } catch (err) {
      const parsed = showError(err, 'Staff create nahi ho saka');
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async () => {
    if (!confirmTarget) return;
    setSubmitting(true);
    try {
      await api.patch(`/users/staff/${confirmTarget._id}`, {
        isActive: !confirmTarget.isActive,
      });
      showSuccess(
        `${confirmTarget.name} ko ${confirmTarget.isActive ? 'deactivate' : 'activate'} kar diya gaya.`
      );
      setConfirmTarget(null);
      await loadData();
    } catch (err) {
      showError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container">
      <div className="card">
        <h2>Staff Management (Sirf Owner)</h2>
        <p className="muted" style={{ marginBottom: '1rem' }}>
          Pharmacist, Staff, aur Delivery accounts banayein aur unhe branches assign karein.
        </p>
        <form onSubmit={handleCreate} noValidate>
          <div className="grid">
            <div className="form-group">
              <label htmlFor="st-name">Poora Naam (Name)</label>
              <input
                id="st-name"
                className={fieldErrors.name ? 'input-error' : ''}
                value={form.name}
                onChange={(e) => {
                  setForm({ ...form, name: e.target.value });
                  setFieldErrors((p) => ({ ...p, name: '' }));
                }}
              />
              {fieldErrors.name && <div className="field-error">{fieldErrors.name}</div>}
            </div>
            <div className="form-group">
              <label htmlFor="st-email">Email</label>
              <input
                id="st-email"
                type="email"
                className={fieldErrors.email ? 'input-error' : ''}
                value={form.email}
                onChange={(e) => {
                  setForm({ ...form, email: e.target.value });
                  setFieldErrors((p) => ({ ...p, email: '' }));
                }}
              />
              {fieldErrors.email && <div className="field-error">{fieldErrors.email}</div>}
            </div>
            <div className="form-group">
              <label htmlFor="st-phone">Mobile Number (10 digits)</label>
              <input
                id="st-phone"
                className={fieldErrors.phone ? 'input-error' : ''}
                value={form.phone}
                onChange={(e) => {
                  setForm({ ...form, phone: e.target.value });
                  setFieldErrors((p) => ({ ...p, phone: '' }));
                }}
              />
              {fieldErrors.phone && <div className="field-error">{fieldErrors.phone}</div>}
            </div>
            <div className="form-group">
              <label htmlFor="st-pass">Password (min 8 chars)</label>
              <input
                id="st-pass"
                type="password"
                className={fieldErrors.password ? 'input-error' : ''}
                value={form.password}
                onChange={(e) => {
                  setForm({ ...form, password: e.target.value });
                  setFieldErrors((p) => ({ ...p, password: '' }));
                }}
              />
              {fieldErrors.password && <div className="field-error">{fieldErrors.password}</div>}
            </div>
            <div className="form-group">
              <label htmlFor="st-role">Role Chunein</label>
              <select
                id="st-role"
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              >
                <option value="Pharmacist">Pharmacist</option>
                <option value="Staff">Staff</option>
                <option value="Delivery">Delivery</option>
              </select>
            </div>
          </div>

          <div className="form-group">
            <label>Assign Branches (1 ya zyada chunein)</label>
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
              {stores.map((s) => (
                <label
                  key={s._id}
                  style={{ fontWeight: 400, display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                >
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
            {fieldErrors.assignedStores && (
              <div className="field-error">{fieldErrors.assignedStores}</div>
            )}
          </div>

          <button className="btn" type="submit" disabled={submitting}>
            {submitting ? 'Saving...' : 'Staff Account Banayein'}
          </button>
        </form>
      </div>

      <div className="card">
        <h3>Maujooda Staff ({staff.length})</h3>
        {loading ? (
          <CardSkeleton count={2} />
        ) : staff.length === 0 ? (
          <EmptyState
            title="Abhi koi staff account nahi hai"
            description="Upar diye form se apna pehla Pharmacist ya Staff account banayein."
          />
        ) : (
          staff.map((u) => (
            <div
              key={u._id}
              style={{
                padding: '0.75rem 0',
                borderBottom: '1px solid var(--border)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.75rem',
                flexWrap: 'wrap',
              }}
            >
              <div>
                <strong>{u.name}</strong> ({u.email}) — <span className="badge">{u.role}</span>{' '}
                {!u.isActive && <span className="badge badge-danger">Inactive</span>}
                <div className="muted">
                  Branches: {(u.assignedStores || []).map((s) => s.name).join(', ') || 'None'}
                </div>
              </div>
              <button
                type="button"
                className={`btn btn-sm ${u.isActive ? 'btn-outline' : ''}`}
                onClick={() => setConfirmTarget(u)}
              >
                {u.isActive ? 'Deactivate' : 'Activate'}
              </button>
            </div>
          ))
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title={confirmTarget?.isActive ? 'Staff Deactivate Karein?' : 'Staff Activate Karein?'}
        message={`Kya aap ${confirmTarget?.name} ka account ${
          confirmTarget?.isActive ? 'deactivate' : 'activate'
        } karna chahte hain?`}
        danger={Boolean(confirmTarget?.isActive)}
        loading={submitting}
        onConfirm={handleToggleActive}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
