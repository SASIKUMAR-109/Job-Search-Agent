import { useState } from 'react';

export default function BlockedCompaniesPanel({ blockedCompanies, onUnblock }) {
  const [open, setOpen] = useState(false);

  return (
    <section className="panel-card">
      <button
        type="button"
        className="panel-header-btn"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
      >
        <div className="panel-title-wrap">
          <span className="panel-title">
            Blocked Companies ({blockedCompanies.length})
          </span>
          <span className="panel-meta">
            Hidden from results and skipped during Gemini scoring
          </span>
        </div>
        <span className="panel-chevron">{open ? 'Hide' : 'Manage'}</span>
      </button>

      {open && (
        <div className="panel-body">
          {blockedCompanies.length === 0 ? (
            <p className="panel-empty">
              No companies blocked yet. Use &quot;Block company&quot; on any job card to hide a
              company with a reason.
            </p>
          ) : (
            <ul className="blocked-list">
              {blockedCompanies.map((item) => (
                <li key={item.companyKey} className="blocked-item">
                  <div>
                    <strong>{item.companyName}</strong>
                    <span className="blocked-reason"> — {item.reason}</span>
                    <div className="blocked-date">
                      Blocked{' '}
                      {new Date(item.blockedAt).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => onUnblock(item.companyKey)}
                  >
                    Unblock
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
