import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Spinner } from './LoadingSkeleton';

export default function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="container">
        <div className="card">
          <Spinner label="Account verify ho raha hai..." />
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (roles && !roles.includes(user.role)) {
    return (
      <div className="container">
        <div className="card alert alert-error" role="alert">
          Access Denied (403): Aapke role ({user.role}) ko is page ka access nahi hai.
        </div>
      </div>
    );
  }

  return children;
}
