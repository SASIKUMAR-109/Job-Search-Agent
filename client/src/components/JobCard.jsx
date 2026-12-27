import { useState } from 'react';

const ROLE_LABELS = {
  react: 'React',
  node: 'Node',
  mern: 'MERN',
  'full stack': 'Full-stack',
  frontend: 'Frontend',
  backend: 'Backend',
};

function formatPostedDate(unixSeconds) {
  if (!unixSeconds || typeof unixSeconds !== 'number') {
    return { formatted: 'Date unavailable', relative: '' };
  }
  const date = new Date(unixSeconds * 1000);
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

export default function JobCard({ job }) {
  const [logoFailed, setLogoFailed] = useState(false);
  const posted = formatPostedDate(job.pubDate);

  const locationTitle =
    job.locationRestrictions && job.locationRestrictions.length > 0
      ? job.locationRestrictions.join(', ')
      : 'No location restrictions (Worldwide, open to India)';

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
            <span className={`badge tier-${job.tier}`}>{job.levelLabel}</span>
          </div>

          <p className="job-company">{job.companyName}</p>

          <div className="job-meta">
            <span className="meta-item" title={locationTitle}>
              <span className="meta-label">Location:</span> {job.locationLabel}
            </span>
            <span className="meta-sep" aria-hidden="true">·</span>
            <span className="meta-item">
              <span className="meta-label">Posted:</span> {posted.formatted}
              {posted.relative ? ` (${posted.relative})` : ''}
            </span>
            {job.employmentType && (
              <>
                <span className="meta-sep" aria-hidden="true">·</span>
                <span className="meta-item">{job.employmentType}</span>
              </>
            )}
          </div>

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
            <a
              href={job.himalayasUrl || 'https://himalayas.app'}
              target="_blank"
              rel="noopener noreferrer"
              className="source-link"
            >
              Source: Himalayas
            </a>
          </div>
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
