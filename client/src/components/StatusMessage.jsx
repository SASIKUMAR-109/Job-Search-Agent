export default function StatusMessage({
  type = 'info',
  title,
  message,
  details,
  actionLabel,
  onAction,
}) {
  return (
    <div className={`status-box status-${type}`} role={type === 'error' ? 'alert' : 'status'}>
      {title && <h2 className="status-title">{title}</h2>}
      <p className="status-message">{message}</p>
      {Array.isArray(details) && details.length > 0 && (
        <ul className="status-details">
          {details.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
      )}
      {actionLabel && onAction && (
        <button type="button" className="status-action-btn" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}
