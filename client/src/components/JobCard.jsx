import { useState } from 'react';

const ROLE_LABELS = {
  react: 'React',
  node: 'Node',
  mern: 'MERN',
  'full stack': 'Full-stack',
  frontend: 'Frontend',
  backend: 'Backend',
};

const PROVIDER_LABELS = {
  himalayas: 'Himalayas',
  remoteok: 'Remote OK',
  greenhouse: 'Greenhouse',
  lever: 'Lever',
  ashby: 'Ashby',
};

function formatDisplayDate(dateValue) {
  if (!dateValue) {
    return { formatted: 'Date unavailable', relative: '' };
  }
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) {
    return { formatted: 'Date unavailable', relative: '' };
  }

  const formatted = date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const diffMs = Date.now() - date.getTime();
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffHours / 24);

  let relative = '';
  if (diffHours < 1) {
    relative = 'Just now';
  } else if (diffHours < 24) {
    relative = `${diffHours}h ago`;
  } else if (diffDays === 1) {
    relative = '1 day ago';
  } else if (diffDays < 30) {
    relative = `${diffDays}d ago`;
  } else {
    const months = Math.floor(diffDays / 30);
    relative = `${months}mo ago`;
  }

  return { formatted, relative };
}

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function getScoreTier(score) {
  if (score >= 75) return 'high';
  if (score >= 50) return 'mid';
  return 'low';
}

export default function JobCard({ job, onBlockCompany }) {
  const [logoFailed, setLogoFailed] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [blockReason, setBlockReason] = useState('');
  const [submittingBlock, setSubmittingBlock] = useState(false);

  const dateToDisplay = job.dateIsFirstSeen ? job.firstSeenAt : job.effectiveDate;
  const dateInfo = formatDisplayDate(dateToDisplay);
  const dateLabel = job.dateIsFirstSeen ? 'First seen' : 'Posted';

  const locationTitle =
    job.locationRestrictions && job.locationRestrictions.length > 0
      ? job.locationRestrictions.join(', ')
      : 'No location restrictions (Worldwide, open to India)';

  const sources =
    Array.isArray(job.sources) && job.sources.length > 0
      ? job.sources
      : [
          {
            provider: job.primaryProvider,
            label: PROVIDER_LABELS[job.primaryProvider] || job.primaryProvider,
            jobUrl: job.applicationLink,
          },
        ];

  const uniqueSourceLinks = [];
  const seenProviders = new Set();
  for (const s of sources) {
    if (!seenProviders.has(s.provider)) {
      seenProviders.add(s.provider);
      uniqueSourceLinks.push(s);
    }
  }

  const handleConfirmBlock = async (e) => {
    e.preventDefault();
    const trimmed = blockReason.trim();
    if (!trimmed) return;
    setSubmittingBlock(true);
    try {
      await onBlockCompany(job.companyName, trimmed);
      setBlocking(false);
      setBlockReason('');
    } finally {
      setSubmittingBlock(false);
    }
  };

  const hasScore = typeof job.matchScore === 'number';

  return (
    <article className="job-card">
      <div className="job-card-main">
        <div className="company-logo-wrap" aria-hidden="true">
          {job.companyLogo && !logoFailed ? (
            <img
              src={job.companyLogo}
              alt=""
              className="company-logo"
              loading="lazy"
              onError={() => setLogoFailed(true)}
            />
          ) : (
            <span className="company-initials">{getInitials(job.companyName)}</span>
          )}
        </div>

        <div className="job-content">
          <div className="job-header-row">
            <h2 className="job-title">{job.title}</h2>
            {job.isNew && <span className="badge badge-new">New</span>}
            <span className={`badge tier-${job.tier}`}>{job.levelLabel}</span>
            {hasScore && (
              <span className={`score-badge score-${getScoreTier(job.matchScore)}`}>
                {job.matchScore}/100{job.scoreIsStale ? ' (outdated)' : ''}
              </span>
            )}
          </div>

          <p className="job-company">{job.companyName}</p>

          <div className="job-meta">
            <span className="meta-item" title={locationTitle}>
              <span className="meta-label">Location:</span> {job.locationLabel}
            </span>
            <span className="meta-sep" aria-hidden="true">·</span>
            <span className="meta-item">
              <span className="meta-label">{dateLabel}:</span> {dateInfo.formatted}
              {dateInfo.relative ? ` (${dateInfo.relative})` : ''}
            </span>
            {job.employmentType && (
              <>
                <span className="meta-sep" aria-hidden="true">·</span>
                <span className="meta-item">{job.employmentType}</span>
              </>
            )}
          </div>

          {hasScore && job.matchReason && (
            <p className="match-reason">
              <strong>Match:</strong> {job.matchReason}
            </p>
          )}

          {job.checkBeforeApplying && (
            <div className="caution-banner" role="note">
              <strong>Check before applying</strong>
              {job.cautionReasons?.length > 0 && (
                <span> — {job.cautionReasons.join(', ')}</span>
              )}
            </div>
          )}

          <div className="job-tags-row">
            {job.matchedRoles?.map((role) => (
              <span key={role} className="role-tag">
                {ROLE_LABELS[role] || role}
              </span>
            ))}
            <span className="source-links">
              Source:{' '}
              {uniqueSourceLinks.map((src, idx) => (
                <span key={`${src.provider}-${idx}`}>
                  {idx > 0 && ', '}
                  <a
                    href={src.jobUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="source-link"
                  >
                    {PROVIDER_LABELS[src.provider] || src.label}
                  </a>
                </span>
              ))}
            </span>
            {!blocking && (
              <button
                type="button"
                className="block-trigger-btn"
                onClick={() => setBlocking(true)}
              >
                Block company
              </button>
            )}
          </div>

          {blocking && (
            <form className="block-form" onSubmit={handleConfirmBlock}>
              <input
                type="text"
                className="text-input block-input"
                placeholder={`Reason for blocking ${job.companyName}...`}
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                required
                autoFocus
              />
              <button
                type="submit"
                className="danger-btn"
                disabled={submittingBlock || !blockReason.trim()}
              >
                {submittingBlock ? 'Blocking...' : 'Confirm'}
              </button>
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  setBlocking(false);
                  setBlockReason('');
                }}
              >
                Cancel
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="job-card-actions">
        <a
          href={job.applicationLink}
          target="_blank"
          rel="noopener noreferrer"
          className="apply-btn"
        >
          Apply
        </a>
      </div>
    </article>
  );
}
