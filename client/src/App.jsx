import { useCallback, useEffect, useState } from 'react';
import FilterBar from './components/FilterBar.jsx';
import JobCard from './components/JobCard.jsx';
import StatusMessage from './components/StatusMessage.jsx';

export default function App() {
  const [jobs, setJobs] = useState([]);
  const [stats, setStats] = useState(null);
  const [warnings, setWarnings] = useState([]);
  const [sourceStatuses, setSourceStatuses] = useState([]);
  const [fetchedAt, setFetchedAt] = useState(null);
  const [hasEverFetched, setHasEverFetched] = useState(true);

  const [roleFilter, setRoleFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('all');
  const [internFresherEntryOnly, setInternFresherEntryOnly] = useState(true);
  const [locationFilter, setLocationFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [notice, setNotice] = useState(null);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        role: roleFilter,
        source: sourceFilter,
        date: dateFilter,
        level: internFresherEntryOnly ? 'intern-entry' : 'preferred',
        location: locationFilter,
      });

      const response = await fetch(`/api/jobs?${params.toString()}`);
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || `Failed to load jobs (HTTP ${response.status}).`);
      }

      setJobs(Array.isArray(data.jobs) ? data.jobs : []);
      setStats(data.stats || null);
      setWarnings(Array.isArray(data.warnings) ? data.warnings : []);
      setSourceStatuses(Array.isArray(data.sourceStatuses) ? data.sourceStatuses : []);
      setFetchedAt(data.fetchedAt || null);
      setHasEverFetched(Boolean(data.hasEverFetched));

      if (typeof data.cooldownRemainingSeconds === 'number') {
        setCooldownSeconds(Math.max(0, data.cooldownRemainingSeconds));
      }
    } catch (err) {
      setError(err.message || 'Could not load jobs from the backend.');
    } finally {
      setLoading(false);
    }
  }, [roleFilter, sourceFilter, dateFilter, internFresherEntryOnly, locationFilter]);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  const handleFetchLatest = async () => {
    setFetching(true);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch('/api/fetch', { method: 'POST' });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || `Fetch failed (HTTP ${response.status}).`);
      }

      if (typeof data.cooldownRemainingSeconds === 'number') {
        setCooldownSeconds(Math.max(0, data.cooldownRemainingSeconds));
      }

      if (data.cooldownActive) {
        setNotice(
          `Cooling down to respect public API rate limits. You can fetch again in ${data.cooldownRemainingSeconds}s.`
        );
      } else if (data.stats) {
        setNotice(
          `Sync complete: ${data.stats.insertedCount} new saved, ${data.stats.updatedCount} updated, ${data.stats.duplicatesMerged} duplicates merged, ${data.stats.hiddenDisappearedCount} disappeared hidden.`
        );
      }

      await loadJobs();
    } catch (err) {
      setError(err.message || 'Could not fetch jobs right now.');
    } finally {
      setFetching(false);
    }
  };

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const hasActiveFilters =
    roleFilter !== 'all' ||
    sourceFilter !== 'all' ||
    dateFilter !== 'all' ||
    internFresherEntryOnly ||
    locationFilter !== 'all';

  const handleResetFilters = () => {
    setRoleFilter('all');
    setSourceFilter('all');
    setDateFilter('all');
    setInternFresherEntryOnly(false);
    setLocationFilter('all');
  };

  const lastUpdatedLabel = fetchedAt
    ? new Date(fetchedAt).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const failedSources = sourceStatuses.filter((s) => !s.ok);

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <p className="eyebrow">Personal Job Search Agent · Phase 2</p>
          <h1>Remote Software Jobs for India</h1>
          <p className="subtitle">
            Software roles (React, Node, MERN, Full-stack, Frontend, Backend) saved in MongoDB
            Atlas from multiple sources — prioritizing internships, freshers, and entry-level roles.
          </p>
        </div>
        <div className="source-badge">
          Sources:{' '}
          <a href="https://himalayas.app" target="_blank" rel="noopener noreferrer">
            Himalayas
          </a>
          ,{' '}
          <a href="https://remoteok.com" target="_blank" rel="noopener noreferrer">
            Remote OK
          </a>
          , Greenhouse, Lever &amp; Ashby
        </div>
      </header>

      <FilterBar
        roleFilter={roleFilter}
        onRoleChange={setRoleFilter}
        sourceFilter={sourceFilter}
        onSourceChange={setSourceFilter}
        dateFilter={dateFilter}
        onDateChange={setDateFilter}
        internFresherEntryOnly={internFresherEntryOnly}
        onLevelToggle={setInternFresherEntryOnly}
        locationFilter={locationFilter}
        onLocationChange={setLocationFilter}
        onFetch={handleFetchLatest}
        fetching={fetching}
        loading={loading}
        cooldownSeconds={cooldownSeconds}
      />

      {notice && <StatusMessage type="info" message={notice} />}

      {!loading && warnings.length > 0 && (
        <StatusMessage
          type="warning"
          title={
            failedSources.length > 0
              ? `${failedSources.length} source${failedSources.length === 1 ? '' : 's'} had issues`
              : 'Some searches could not be loaded'
          }
          message="Showing jobs from all sources that succeeded. Disappeared jobs from failed sources were kept visible."
          details={warnings}
        />
      )}

      {!error && stats && !loading && hasEverFetched && (
        <div className="summary-strip" aria-live="polite">
          <span>
            <strong>{jobs.length}</strong> {jobs.length === 1 ? 'job' : 'jobs'} shown
          </span>
          {stats.duplicatesMerged > 0 && (
            <>
              <span className="summary-sep">·</span>
              <span>{stats.duplicatesMerged} duplicates merged</span>
            </>
          )}
          {stats.experienceExcludedCount > 0 && (
            <>
              <span className="summary-sep">·</span>
              <span>{stats.experienceExcludedCount} asking 2+ yrs excluded</span>
            </>
          )}
          {stats.outdatedTitleRemoved > 0 && (
            <>
              <span className="summary-sep">·</span>
              <span>{stats.outdatedTitleRemoved} outdated hidden</span>
            </>
          )}
          {stats.hiddenDisappearedCount > 0 && (
            <>
              <span className="summary-sep">·</span>
              <span>{stats.hiddenDisappearedCount} disappeared hidden</span>
            </>
          )}
          {lastUpdatedLabel && (
            <>
              <span className="summary-sep">·</span>
              <span>Last fetched {lastUpdatedLabel}</span>
            </>
          )}
        </div>
      )}

      <main className="jobs-container">
        {(loading || fetching) && (
          <div className="skeleton-list" aria-label="Loading jobs">
            {[1, 2, 3, 4].map((item) => (
              <div key={item} className="skeleton-card" />
            ))}
          </div>
        )}

        {!loading && !fetching && error && (
          <StatusMessage
            type="error"
            title="Unable to load jobs"
            message={error}
            actionLabel="Retry"
            onAction={loadJobs}
          />
        )}

        {!loading && !fetching && !error && !hasEverFetched && (
          <StatusMessage
            type="empty"
            title="No jobs fetched yet"
            message="MongoDB Atlas is connected. Click below to fetch listings from Himalayas, Remote OK, Greenhouse, Lever, and Ashby."
            actionLabel="Fetch Jobs Now"
            onAction={handleFetchLatest}
          />
        )}

        {!loading && !fetching && !error && hasEverFetched && jobs.length === 0 && (
          <StatusMessage
            type="empty"
            title="No matching jobs found"
            message={
              hasActiveFilters
                ? 'No saved active jobs matched your current filters. Try widening the date filter, selecting "All Sources", or switching to "All Eligible".'
                : 'No active jobs were found in the database. Try clicking "Fetch Latest".'
            }
            actionLabel={hasActiveFilters ? 'Reset Filters' : 'Fetch Latest'}
            onAction={hasActiveFilters ? handleResetFilters : handleFetchLatest}
          />
        )}

        {!loading && !fetching && !error && jobs.length > 0 && (
          <div className="jobs-list">
            {jobs.map((job) => (
              <JobCard key={job.id} job={job} />
            ))}
          </div>
        )}
      </main>

      <footer className="app-footer">
        <p>
          Jobs aggregated from{' '}
          <a href="https://himalayas.app" target="_blank" rel="noopener noreferrer">
            Himalayas
          </a>
          ,{' '}
          <a href="https://remoteok.com" target="_blank" rel="noopener noreferrer">
            Remote OK
          </a>
          , and public Greenhouse, Lever &amp; Ashby career boards. Links point directly to the
          original job sources.
        </p>
      </footer>
    </div>
  );
}
