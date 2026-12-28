import { useCallback, useEffect, useState } from 'react';
import FilterBar from './components/FilterBar.jsx';
import JobCard from './components/JobCard.jsx';
import StatusMessage from './components/StatusMessage.jsx';
import ProfilePanel from './components/ProfilePanel.jsx';
import BlockedCompaniesPanel from './components/BlockedCompaniesPanel.jsx';
import LoginScreen from './components/LoginScreen.jsx';

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authEnabled, setAuthEnabled] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);

  const [jobs, setJobs] = useState([]);
  const [stats, setStats] = useState(null);
  const [warnings, setWarnings] = useState([]);
  const [sourceStatuses, setSourceStatuses] = useState([]);
  const [fetchedAt, setFetchedAt] = useState(null);
  const [hasEverFetched, setHasEverFetched] = useState(true);
  const [unscoredCount, setUnscoredCount] = useState(0);
  const [newCount, setNewCount] = useState(0);
  const [geminiConfigured, setGeminiConfigured] = useState(false);

  const [profile, setProfile] = useState(null);
  const [blockedCompanies, setBlockedCompanies] = useState([]);

  const [roleFilter, setRoleFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('all');
  const [onlyNew, setOnlyNew] = useState(false);
  const [internFresherEntryOnly, setInternFresherEntryOnly] = useState(true);
  const [locationFilter, setLocationFilter] = useState('all');
  const [sortMode, setSortMode] = useState('priority');

  const [loading, setLoading] = useState(true);
  const [fetching, setFetching] = useState(false);
  const [scoring, setScoring] = useState(false);
  const [error, setError] = useState(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [notice, setNotice] = useState(null);
  const [noticeType, setNoticeType] = useState('info');

  const checkAuth = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status', { credentials: 'include' });
      const data = await res.json().catch(() => ({}));
      setAuthEnabled(Boolean(data.authEnabled));
      setAuthenticated(Boolean(data.authenticated));
    } catch {
      setAuthEnabled(false);
      setAuthenticated(false);
    } finally {
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  const handleUnauthorized = useCallback(() => {
    setAuthenticated(false);
    setAuthEnabled(true);
    setJobs([]);
  }, []);

  const loadJobs = useCallback(async () => {
    if (!authenticated) return;
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        role: roleFilter,
        source: sourceFilter,
        date: dateFilter,
        onlyNew: onlyNew ? 'true' : 'false',
        level: internFresherEntryOnly ? 'intern-entry' : 'preferred',
        location: locationFilter,
        sort: sortMode,
      });

      const response = await fetch(`/api/jobs?${params.toString()}`, {
        credentials: 'include',
      });
      if (response.status === 401) {
        handleUnauthorized();
        return;
      }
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
      setUnscoredCount(typeof data.unscoredFilteredCount === 'number' ? data.unscoredFilteredCount : 0);
      setNewCount(typeof data.newCount === 'number' ? data.newCount : 0);
      setGeminiConfigured(Boolean(data.geminiConfigured));

      if (typeof data.cooldownRemainingSeconds === 'number') {
        setCooldownSeconds(Math.max(0, data.cooldownRemainingSeconds));
      }
    } catch (err) {
      setError(err.message || 'Could not load jobs from the backend.');
    } finally {
      setLoading(false);
    }
  }, [
    authenticated,
    roleFilter,
    sourceFilter,
    dateFilter,
    onlyNew,
    internFresherEntryOnly,
    locationFilter,
    sortMode,
    handleUnauthorized,
  ]);

  const loadProfileAndBlocked = useCallback(async () => {
    if (!authenticated) return;
    try {
      const [profileRes, blockedRes] = await Promise.all([
        fetch('/api/profile', { credentials: 'include' }),
        fetch('/api/blocked-companies', { credentials: 'include' }),
      ]);
      if (profileRes.status === 401 || blockedRes.status === 401) {
        handleUnauthorized();
        return;
      }
      if (profileRes.ok) {
        const pData = await profileRes.json();
        setProfile(pData);
        setGeminiConfigured(Boolean(pData.geminiConfigured));
      }
      if (blockedRes.ok) {
        const bData = await blockedRes.json();
        setBlockedCompanies(Array.isArray(bData.blockedCompanies) ? bData.blockedCompanies : []);
      }
    } catch {
      // Handled by main loadJobs error state if backend/DB is down.
    }
  }, [authenticated, handleUnauthorized]);

  useEffect(() => {
    if (authenticated) {
      loadJobs();
    }
  }, [authenticated, loadJobs]);

  useEffect(() => {
    if (authenticated) {
      loadProfileAndBlocked();
    }
  }, [authenticated, loadProfileAndBlocked]);

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
    setAuthenticated(false);
    setJobs([]);
    setProfile(null);
    setBlockedCompanies([]);
  };

  const handleFetchLatest = async () => {
    setFetching(true);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch('/api/fetch', {
        method: 'POST',
        credentials: 'include',
      });
      if (response.status === 401) {
        handleUnauthorized();
        return;
      }
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || `Fetch failed (HTTP ${response.status}).`);
      }

      if (typeof data.cooldownRemainingSeconds === 'number') {
        setCooldownSeconds(Math.max(0, data.cooldownRemainingSeconds));
      }

      setNoticeType('info');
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

  const handleScoreFiltered = async () => {
    setScoring(true);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch('/api/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          role: roleFilter,
          source: sourceFilter,
          date: dateFilter,
          onlyNew,
          level: internFresherEntryOnly ? 'intern-entry' : 'preferred',
          location: locationFilter,
        }),
      });
      if (response.status === 401) {
        handleUnauthorized();
        return;
      }
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || `Scoring failed (HTTP ${response.status}).`);
      }

      if (data.rateLimitHit) {
        setNoticeType('warning');
        setNotice(
          `Scored ${data.scored} job${data.scored === 1 ? '' : 's'} before hitting the Gemini free-tier limit. ${data.remaining} remaining — click Score Filtered later to continue.`
        );
      } else if (data.message && data.totalQueued === 0) {
        setNoticeType('info');
        setNotice(data.message);
      } else {
        setNoticeType(data.failed > 0 ? 'warning' : 'info');
        setNotice(
          `Scored ${data.scored} job${data.scored === 1 ? '' : 's'} with ${data.model}${data.failed ? ` (${data.failed} failed)` : ''}${data.alreadyUpToDate ? ` · ${data.alreadyUpToDate} already up to date` : ''}.`
        );
      }

      if (data.scored > 0) {
        setSortMode('score');
      }
      await loadJobs();
    } catch (err) {
      setError(err.message || 'Could not score jobs.');
    } finally {
      setScoring(false);
    }
  };

  const handleBlockCompany = async (companyName, reason) => {
    setError(null);
    const response = await fetch('/api/blocked-companies', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ companyName, reason }),
    });
    if (response.status === 401) {
      handleUnauthorized();
      return;
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(data.error || 'Could not block company.');
      return;
    }
    setNoticeType('info');
    setNotice(`Blocked ${companyName} ("${reason}"). Its jobs are hidden and excluded from scoring.`);
    await Promise.all([loadJobs(), loadProfileAndBlocked()]);
  };

  const handleUnblockCompany = async (companyKey) => {
    setError(null);
    const response = await fetch(`/api/blocked-companies/${encodeURIComponent(companyKey)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (response.status === 401) {
      handleUnauthorized();
      return;
    }
    if (!response.ok) {
      setError('Could not unblock company.');
      return;
    }
    setNoticeType('info');
    setNotice('Company unblocked. Its active jobs are visible again.');
    await Promise.all([loadJobs(), loadProfileAndBlocked()]);
  };

  const handleProfileUpdated = (updatedProfile) => {
    setProfile(updatedProfile);
    setGeminiConfigured(Boolean(updatedProfile.geminiConfigured));
    loadJobs();
  };

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  if (!authChecked) {
    return (
      <div className="login-shell">
        <p className="panel-meta">Checking session...</p>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <LoginScreen
        onAuthenticated={() => {
          setAuthenticated(true);
        }}
      />
    );
  }

  const hasActiveFilters =
    roleFilter !== 'all' ||
    sourceFilter !== 'all' ||
    dateFilter !== 'all' ||
    onlyNew ||
    internFresherEntryOnly ||
    locationFilter !== 'all';

  const handleResetFilters = () => {
    setRoleFilter('all');
    setSourceFilter('all');
    setDateFilter('all');
    setOnlyNew(false);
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
          <p className="eyebrow">Personal Job Search Agent · Phase 4</p>
          <h1>Remote Software Jobs for India</h1>
          <p className="subtitle">
            Multi-source jobs matched against your sanitized resume and skills using Gemini —
            prioritizing internships, freshers, and entry-level roles.
          </p>
        </div>
        <div className="header-right">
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
          {authEnabled && (
            <button type="button" className="link-btn logout-btn" onClick={handleLogout}>
              Sign out
            </button>
          )}
        </div>
      </header>

      <ProfilePanel profile={profile} onProfileUpdated={handleProfileUpdated} />
      <BlockedCompaniesPanel
        blockedCompanies={blockedCompanies}
        onUnblock={handleUnblockCompany}
      />

      <FilterBar
        roleFilter={roleFilter}
        onRoleChange={setRoleFilter}
        sourceFilter={sourceFilter}
        onSourceChange={setSourceFilter}
        dateFilter={dateFilter}
        onDateChange={setDateFilter}
        onlyNew={onlyNew}
        onOnlyNewToggle={setOnlyNew}
        newCount={newCount}
        internFresherEntryOnly={internFresherEntryOnly}
        onLevelToggle={setInternFresherEntryOnly}
        locationFilter={locationFilter}
        onLocationChange={setLocationFilter}
        sortMode={sortMode}
        onSortChange={setSortMode}
        onFetch={handleFetchLatest}
        onScore={handleScoreFiltered}
        fetching={fetching}
        scoring={scoring}
        loading={loading}
        cooldownSeconds={cooldownSeconds}
        unscoredCount={unscoredCount}
        geminiConfigured={geminiConfigured}
      />

      {notice && <StatusMessage type={noticeType} message={notice} />}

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
          {unscoredCount > 0 && (
            <>
              <span className="summary-sep">·</span>
              <span>{unscoredCount} unscored / outdated</span>
            </>
          )}
          {blockedCompanies.length > 0 && (
            <>
              <span className="summary-sep">·</span>
              <span>{blockedCompanies.length} blocked</span>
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
                ? 'No saved active jobs matched your current filters. Try clearing "New Only", widening the date filter, or switching to "All Eligible".'
                : 'No active jobs were found in the database. Try clicking "Fetch Latest".'
            }
            actionLabel={hasActiveFilters ? 'Reset Filters' : 'Fetch Latest'}
            onAction={hasActiveFilters ? handleResetFilters : handleFetchLatest}
          />
        )}

        {!loading && !fetching && !error && jobs.length > 0 && (
          <div className="jobs-list">
            {jobs.map((job) => (
              <JobCard
                key={job.id}
                job={job}
                onBlockCompany={handleBlockCompany}
              />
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
