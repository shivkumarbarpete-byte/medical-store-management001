import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../api/axios';
import { useToast } from '../context/ToastContext';

export default function ForgotResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const tokenFromUrl = searchParams.get('token') || '';
  const { showSuccess, showError } = useToast();

  const [email, setEmail] = useState('');
  const [token, setToken] = useState(tokenFromUrl);
  const [newPassword, setNewPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const handleForgot = async (e) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFieldErrors({ email: 'Sahi email address likhein' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post('/auth/forgot-password', { email: email.trim() });
      showSuccess(res.data.message);
    } catch (err) {
      const parsed = showError(err, 'Request failed');
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    const errs = {};
    if (token.trim().length < 10) errs.token = 'Valid reset token zaroori hai';
    if (newPassword.length < 8) errs.newPassword = 'Password kam se kam 8 characters ka hona chahiye';
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmitting(true);
    try {
      const res = await api.post('/auth/reset-password', {
        token: token.trim(),
        newPassword,
      });
      showSuccess(res.data.message);
    } catch (err) {
      const parsed = showError(err, 'Reset failed');
      setFieldErrors(parsed.fieldErrors);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container">
      <div className="card auth-card">
        <h2>{tokenFromUrl ? 'Naya Password Set Karein' : 'Password Reset'}</h2>

        {!tokenFromUrl ? (
          <form onSubmit={handleForgot} noValidate>
            <div className="form-group">
              <label htmlFor="fp-email">Registered Email</label>
              <input
                id="fp-email"
                type="email"
                className={fieldErrors.email ? 'input-error' : ''}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setFieldErrors({});
                }}
              />
              {fieldErrors.email && <div className="field-error">{fieldErrors.email}</div>}
            </div>
            <button className="btn" type="submit" disabled={submitting} style={{ width: '100%' }}>
              {submitting ? 'Sending...' : 'Reset Link Bhejein'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleReset} noValidate>
            <div className="form-group">
              <label htmlFor="rp-token">Reset Token</label>
              <input
                id="rp-token"
                type="text"
                className={fieldErrors.token ? 'input-error' : ''}
                value={token}
                onChange={(e) => {
                  setToken(e.target.value);
                  setFieldErrors((p) => ({ ...p, token: '' }));
                }}
              />
              {fieldErrors.token && <div className="field-error">{fieldErrors.token}</div>}
            </div>
            <div className="form-group">
              <label htmlFor="rp-password">Naya Password (min 8 chars)</label>
              <input
                id="rp-password"
                type="password"
                className={fieldErrors.newPassword ? 'input-error' : ''}
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  setFieldErrors((p) => ({ ...p, newPassword: '' }));
                }}
              />
              {fieldErrors.newPassword && (
                <div className="field-error">{fieldErrors.newPassword}</div>
              )}
            </div>
            <button className="btn" type="submit" disabled={submitting} style={{ width: '100%' }}>
              {submitting ? 'Updating...' : 'Password Update Karein'}
            </button>
          </form>
        )}

        <p style={{ marginTop: '1rem', fontSize: '0.9rem' }}>
          <Link to="/login">Wapas Login par jaayein</Link>
        </p>
      </div>
    </div>
  );
}
