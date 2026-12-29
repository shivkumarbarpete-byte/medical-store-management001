import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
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

function Navbar() {
  const { user, logout } = useAuth();
  return (
    <nav className="navbar">
      <Link className="nav-brand" to="/dashboard">
        Pooja & Shree Shyam Medical
      </Link>
      <div className="nav-links">
        {user ? (
          <>
            <Link to="/dashboard">Dashboard</Link>
            {user.role === 'Customer' && <Link to="/order">Order Medicine</Link>}
            {['Owner', 'Pharmacist', 'Staff'].includes(user.role) && (
              <>
                <Link to="/inventory">Inventory</Link>
                <Link to="/billing">Billing</Link>
                <Link to="/store-orders">Orders</Link>
              </>
            )}
            {user.role === 'Owner' && <Link to="/owner/staff">Staff</Link>}
            {user.role === 'Owner' && <Link to="/owner/stores">Stores</Link>}
            <button className="btn btn-outline" onClick={logout}>
              Logout
            </button>
          </>
        ) : (
          <>
            <Link to="/login">Login</Link>
            <Link to="/register">Register</Link>
          </>
        )}
      </div>
    </nav>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Navbar />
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
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
