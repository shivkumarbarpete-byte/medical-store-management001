import { useEffect, useState } from 'react';
import { BrowserRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { subscribeSlowRequest } from './api/axios';
import ProtectedRoute from './components/ProtectedRoute';
import { Spinner } from './components/LoadingSkeleton';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotResetPasswordPage from './pages/ForgotResetPasswordPage';
import DashboardPage from './pages/DashboardPage';
import StaffManagementPage from './pages/StaffManagementPage';
import StoreSettingsPage from './pages/StoreSettingsPage';
import InventoryPage from './pages/InventoryPage';
import BillingPage from './pages/BillingPage';
import CustomerOrderPage from './pages/CustomerOrderPage';
import StoreOrdersPage from './pages/StoreOrdersPage';
import DeliveryPage from './pages/DeliveryPage';

function Navbar() {
  const { user, logout } = useAuth();
  const { showSuccess, showError } = useToast();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await logout();
      setMenuOpen(false);
      showSuccess('Aap safely logout ho gaye hain.');
    } catch (err) {
      showError(err);
    }
  };

  const closeMenu = () => setMenuOpen(false);

  return (
    <header>
      <nav className="navbar" aria-label="Main Navigation">
        <NavLink className="nav-brand" to="/dashboard" onClick={closeMenu}>
          Pooja & Shree Shyam Medical
        </NavLink>
        <button
          type="button"
          className="nav-toggle"
          aria-expanded={menuOpen}
          aria-controls="primary-nav-links"
          onClick={() => setMenuOpen((o) => !o)}
        >
          {menuOpen ? '✕ Close' : '☰ Menu'}
        </button>
        <div id="primary-nav-links" className={`nav-links ${menuOpen ? 'open' : ''}`}>
          {user ? (
            <>
              <NavLink to="/dashboard" onClick={closeMenu}>
                Dashboard
              </NavLink>
              {user.role === 'Customer' && (
                <NavLink to="/order" onClick={closeMenu}>
                  Order Medicine
                </NavLink>
              )}
              {user.role === 'Delivery' && (
                <NavLink to="/deliveries" onClick={closeMenu}>
                  My Deliveries
                </NavLink>
              )}
              {['Owner', 'Pharmacist', 'Staff'].includes(user.role) && (
                <>
                  <NavLink to="/inventory" onClick={closeMenu}>
                    Inventory
                  </NavLink>
                  <NavLink to="/billing" onClick={closeMenu}>
                    Billing
                  </NavLink>
                  <NavLink to="/store-orders" onClick={closeMenu}>
                    Orders
                  </NavLink>
                </>
              )}
              {user.role === 'Owner' && (
                <>
                  <NavLink to="/owner/staff" onClick={closeMenu}>
                    Staff
                  </NavLink>
                  <NavLink to="/owner/stores" onClick={closeMenu}>
                    Stores
                  </NavLink>
                </>
              )}
              <button type="button" className="btn btn-outline btn-sm" onClick={handleLogout}>
                Logout ({user.role})
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login" onClick={closeMenu}>
                Login
              </NavLink>
              <NavLink to="/register" onClick={closeMenu}>
                Register
              </NavLink>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}

function SlowServerBanner() {
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => subscribeSlowRequest(setIsSlow), []);
  if (!isSlow) return null;
  return (
    <div className="wake-banner" role="status" aria-live="polite">
      <Spinner label="Server is waking up, please wait... (Pehli request mein thoda samay lag sakta hai)" />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Navbar />
          <SlowServerBanner />
          <main>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotResetPasswordPage />} />
              <Route path="/reset-password" element={<ForgotResetPasswordPage />} />
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <DashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/staff"
                element={
                  <ProtectedRoute roles={['Owner']}>
                    <StaffManagementPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/stores"
                element={
                  <ProtectedRoute roles={['Owner']}>
                    <StoreSettingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/inventory"
                element={
                  <ProtectedRoute roles={['Owner', 'Pharmacist', 'Staff']}>
                    <InventoryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/billing"
                element={
                  <ProtectedRoute roles={['Owner', 'Pharmacist', 'Staff']}>
                    <BillingPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/order"
                element={
                  <ProtectedRoute roles={['Customer']}>
                    <CustomerOrderPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/store-orders"
                element={
                  <ProtectedRoute roles={['Owner', 'Pharmacist', 'Staff']}>
                    <StoreOrdersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/deliveries"
                element={
                  <ProtectedRoute roles={['Delivery']}>
                    <DeliveryPage />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </main>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
