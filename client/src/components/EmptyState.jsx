import { Link } from 'react-router-dom';

export default function EmptyState({
  title,
  description,
  actionLabel,
  actionTo,
  onAction,
}) {
  return (
    <div className="empty-state">
      <h4>{title}</h4>
      {description && <p className="muted" style={{ marginTop: '0.3rem' }}>{description}</p>}
      {actionLabel && actionTo && (
        <Link className="btn" to={actionTo} style={{ marginTop: '0.85rem' }}>
          {actionLabel}
        </Link>
      )}
      {actionLabel && onAction && (
        <button type="button" className="btn" onClick={onAction} style={{ marginTop: '0.85rem' }}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}
