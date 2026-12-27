import { useCallback, useEffect, useState } from 'react';
import FilterBar from './components/FilterBar.jsx';
import JobCard from './components/JobCard.jsx';
import StatusMessage from './components/StatusMessage.jsx';

export default function App() {
  const [jobs, setJobs] = useState([]);
  const [stats, setStats] = useState(null);
  const [warnings, setWarnings] = useState([]);
  const [fetchedAt, setFetchedAt] = useState(null);
  const [fromCache, setFromCache] = useState(false);

  const [roleFilter, setRoleFilter] = useState('all');
  const [internFresherEntryOnly, setInternFresherEntryOnly] = useState(true);
  const [locationFilter, setLocationFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [notice, setNotice] = useState(null);

  const loadJobs = useCallback(
    async ({ refresh = false } = {}) => {
      setLoading(true);
      setError(null);
      setNotice(null);

      try {
        const params = new URLSearchParams({
          role: roleFilter,
          level: internFresherEntryOnly ? 'intern-entry' : 'preferred',
          location: locationFilter,
        });
        if (refresh) {
          params.set('refresh', 'true');
        }

        const response = await fetch(`/api/jobs?${params.toString()}`);
        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(
            data.error || `Failed to fetch jobs (HTTP ${response.status}).`
          );
        }

        setJobs(Array.isArray(data.jobs) ? data.jobs : []);
        setStats(data.stats || null);
        setWarnings(Array.isArray(data.warnings) ? data.warnings : []);
        setFetchedAt(data.fetchedAt || null);
        setFromCache(Boolean(data.fromCache));

        if (typeof data.cooldownRemainingSeconds === 'number') {
          setCooldownSeconds(Math.max(0, data.cooldownRemainingSeconds));
        }

        if (refresh && data.cooldownActive) {
          setNotice(
            `Showing cached results to avoid Himalayas rate limits. You can refresh again in ${data.cooldownRemainingSeconds}s.`
          );
        }
      } catch (err) {
        setError(
          err.message || 'Could not load jobs from the backend. Please try again.'
        );
      } finally {
        setLoading(false);
      }
    },
    [roleFilter, internFresherEntryOnly, locationFilter]
  );

  useEffect(() => {
    loadJobs({ refresh: false });
  }, [loadJobs]);

  // Countdown timer for the manual Refresh cooldown.
  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const handleResetFilters = () => {
    setRoleFilter('all');
    setInternFresherEntryOnly(false);
    setLocationFilter('all');
  };

  const lastUpdatedLabel = fetchedAt
    ? new Date(fetchedAt).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <p className="eyebrow">Personal Job Search Agent · Phase 1</p>
          <h1>Remote Software Jobs for India</h1>
          <p className="subtitle">
            Software roles (React, Node, MERN, Full-stack, Frontend, Backend) open to
            candidates in India — prioritizing internships, freshers, and entry-level openings.
          </p>
        </div>
        <div className="source-badge">
          Jobs sourced from{' '}
          <a
            href="https://himalayas.app"
            target="_blank"
            rel="noopener noreferrer"
          >
            Himalayas
          </a>
        </div>
      </header>

      <FilterBar
        roleFilter={roleFilter}
        onRoleChange={setRoleFilter}
        internFresherEntryOnly={internFresherEntryOnly}
        onLevelToggle={setInternFresherEntryOnly}
        locationFilter={locationFilter}
        onLocationChange={setLocationFilter}
        onRefresh={() => loadJobs({ refresh: true })}
        loading={loading}
        cooldownSeconds={cooldownSeconds}
      />

      {notice && (
        <StatusMessage type="info" message={notice} />
      )}

      {!loading && warnings.length > 0 && (
        <StatusMessage
          type="warning"
          title="Some searches could not be loaded"
          message="Showing jobs from the searches that succeeded:"
          details={warnings}
        />
      )}

      {!error && stats && !loading && (
        <div className="summary-strip" aria-live="polite">
          <span>
            <strong>{jobs.length}</strong> {jobs.length === 1 ? 'job' : 'jobs'} shown
          </span>
          <span className="summary-sep">·</span>
          <span>{stats.duplicatesRemoved} duplicates removed</span>
          <span className="summary-sep">·</span>
          <span>
            {stats.experienceExcludedCount} asking 2+ yrs excluded
          </span>
          {stats.nonSoftwareRemoved > 0 && (
            <>
              <span className="summary-sep">·</span>
              <span>{stats.nonSoftwareRemoved} non-software filtered out</span>
            </>
          )}
          {stats.outdatedTitleRemoved > 0 && (
            <>
              <span className="summary-sep">·</span>
              <span>{stats.outdatedTitleRemoved} outdated hidden</span>
            </>
          )}
          {lastUpdatedLabel && (
            <>
              <span className="summary-sep">·</span>
              <span>
                Updated {lastUpdatedLabel}
                {fromCache ? ' (cached)' : ''}
              </span>
            </>
          )}
        </div>
      )}

      <main className="jobs-container">
        {loading && (
          <div className="skeleton-list" aria-label="Loading jobs">
            {[1, 2, 3, 4].map((item) => (
              <div key={item} className="skeleton-card" />
            ))}
          </div>
        )}

        {!loading && error && (
          <StatusMessage
            type="error"
            title="Unable to load jobs"
            message={error}
            actionLabel="Try Again"
            onAction={() => loadJobs({ refresh: true })}
          />
        )}

        {!loading && !error && jobs.length === 0 && (
          <StatusMessage
            type="empty"
            title="No matching jobs found"
            message={
              roleFilter !== 'all' || internFresherEntryOnly || locationFilter !== 'all'
                ? 'No open India-eligible software jobs matched your current filters. Try switching to "All Eligible", changing the role, or including worldwide roles.'
                : 'No open India-eligible software jobs were returned by Himalayas right now. Try refreshing in a moment.'
            }
            actionLabel={
              roleFilter !== 'all' || internFresherEntryOnly || locationFilter !== 'all'
                ? 'Reset Filters'
                : 'Refresh'
            }
            onAction={
              roleFilter !== 'all' || internFresherEntryOnly || locationFilter !== 'all'
                ? handleResetFilters
                : () => loadJobs({ refresh: true })
            }
          />
        )}

        {!loading && !error && jobs.length > 0 && (
          <div className="jobs-list">
            {jobs.map((job) => (
              <JobCard key={job.id} job={job} />
            ))}
          </div>
        )}
      </main>

      <footer className="app-footer">
        <p>
          Job listings provided by{' '}
          <a
            href="https://himalayas.app"
            target="_blank"
            rel="noopener noreferrer"
          >
            Himalayas Remote Jobs API
          </a>
          . Every Apply button opens the original Himalayas application link unchanged.
        </p>
      </footer>
    </div>
  );
}
