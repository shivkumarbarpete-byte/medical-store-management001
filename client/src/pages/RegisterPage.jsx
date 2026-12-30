import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function RegisterPage() {
  const { register } = useAuth();
  const { showSuccess, showError } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const validate = () => {
    const errs = {};
    if (form.name.trim().length < 2) errs.name = 'Naam kam se kam 2 letters ka hona chahiye';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      errs.email = 'Sahi email address likhein';
    }
    if (!/^[6-9]\d{9}$/.test(form.phone.trim())) {
      errs.phone = '10-digit Indian mobile number likhein (6-9 se shuru)';
    }
    if (form.password.length < 8) {
      errs.password = 'Password kam se kam 8 characters ka hona chahiye';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setSubmitting(true);
    try {
      await register({
        ...form,
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
      });
      showSuccess('Aapka Customer account ban gaya hai!');
      navigate('/dashboard');
    } catch (err) {
      const parsed = showError(err, 'Registration failed');
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container">
      <div className="card auth-card">
        <h2>Customer Registration</h2>
        <p className="muted" style={{ marginBottom: '1rem' }}>
          Sirf customers self-register kar sakte hain. Staff accounts Owner banate hain.
        </p>
        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label htmlFor="reg-name">Poora Naam (Full Name)</label>
            <input
              id="reg-name"
              type="text"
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
            <label htmlFor="reg-email">Email Address</label>
            <input
              id="reg-email"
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
            <label htmlFor="reg-phone">Mobile Number (10 digits)</label>
            <input
              id="reg-phone"
              type="tel"
              className={fieldErrors.phone ? 'input-error' : ''}
              value={form.phone}
              onChange={(e) => {
                setForm({ ...form, phone: e.target.value });
                setFieldErrors((p) => ({ ...p, phone: '' }));
              }}
              placeholder="9876543210"
            />
            {fieldErrors.phone && <div className="field-error">{fieldErrors.phone}</div>}
          </div>
          <div className="form-group">
            <label htmlFor="reg-password">Password (min 8 characters)</label>
            <input
              id="reg-password"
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
          <button className="btn" type="submit" disabled={submitting} style={{ width: '100%' }}>
            {submitting ? 'Account ban raha hai...' : 'Register Karein'}
          </button>
        </form>
        <p style={{ marginTop: '1rem', fontSize: '0.9rem' }}>
          Pehle se account hai? <Link to="/login">Login karein</Link>
        </p>
      </div>
    </div>
  );
}
