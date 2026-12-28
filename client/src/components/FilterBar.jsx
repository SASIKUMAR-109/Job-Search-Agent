const ROLE_OPTIONS = [
  { value: 'all', label: 'All Roles' },
  { value: 'react', label: 'React' },
  { value: 'node', label: 'Node' },
  { value: 'mern', label: 'MERN' },
  { value: 'full stack', label: 'Full-stack' },
  { value: 'frontend', label: 'Frontend' },
  { value: 'backend', label: 'Backend' },
];

const SOURCE_OPTIONS = [
  { value: 'all', label: 'All Sources' },
  { value: 'himalayas', label: 'Himalayas' },
  { value: 'remoteok', label: 'Remote OK' },
  { value: 'greenhouse', label: 'Greenhouse' },
  { value: 'lever', label: 'Lever' },
  { value: 'ashby', label: 'Ashby' },
];

const DATE_OPTIONS = [
  { value: 'all', label: 'All Dates' },
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
];

export default function FilterBar({
  roleFilter,
  onRoleChange,
  sourceFilter,
  onSourceChange,
  dateFilter,
  onDateChange,
  onlyNew,
  onOnlyNewToggle,
  newCount,
  internFresherEntryOnly,
  onLevelToggle,
  locationFilter,
  onLocationChange,
  sortMode,
  onSortChange,
  onFetch,
  onScore,
  fetching,
  scoring,
  loading,
  cooldownSeconds,
  unscoredCount,
  geminiConfigured,
}) {
  const fetchDisabled = fetching || scoring || loading || cooldownSeconds > 0;
  const scoreDisabled =
    scoring || fetching || loading || !geminiConfigured || unscoredCount === 0;

  return (
    <section className="filter-bar" aria-label="Job filters">
      <div className="filter-row">
        <div className="filter-group">
          <span className="filter-label">Stack / Role</span>
          <div className="chip-row" role="group" aria-label="Filter by role">
            {ROLE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`chip ${roleFilter === option.value ? 'active' : ''}`}
                onClick={() => onRoleChange(option.value)}
                aria-pressed={roleFilter === option.value}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="action-btn-group">
          <button
            type="button"
            className="score-btn"
            onClick={onScore}
            disabled={scoreDisabled}
            title={
              !geminiConfigured
                ? 'Add GEMINI_API_KEY to environment variables to enable AI match scoring'
                : unscoredCount === 0
                  ? 'All filtered jobs are already scored for your current resume and skills'
                  : 'Score filtered jobs using Gemini free tier (internships & fresher roles first)'
            }
          >
            {scoring
              ? 'Scoring...'
              : unscoredCount > 0
                ? `Score Filtered (${unscoredCount})`
                : 'All Scored'}
          </button>

          <button
            type="button"
            className="refresh-btn"
            onClick={onFetch}
            disabled={fetchDisabled}
            title={
              cooldownSeconds > 0
                ? `Please wait ${cooldownSeconds}s before fetching again to respect public API rate limits.`
                : 'Fetch fresh listings from all sources and save to MongoDB Atlas'
            }
          >
            {fetching
              ? 'Fetching...'
              : cooldownSeconds > 0
                ? `Fetch (${cooldownSeconds}s)`
                : 'Fetch Latest'}
          </button>
        </div>
      </div>

      <div className="filter-row secondary">
        <div className="filter-group">
          <span className="filter-label">Source</span>
          <div className="chip-row" role="group" aria-label="Filter by source">
            {SOURCE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`chip ${sourceFilter === option.value ? 'active' : ''}`}
                onClick={() => onSourceChange(option.value)}
                aria-pressed={sourceFilter === option.value}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="toggle-group" role="group" aria-label="Sort jobs">
          <button
            type="button"
            className={`toggle-btn ${sortMode === 'score' ? 'active' : ''}`}
            onClick={() => onSortChange('score')}
            aria-pressed={sortMode === 'score'}
          >
            Match Score
          </button>
          <button
            type="button"
            className={`toggle-btn ${sortMode === 'priority' ? 'active' : ''}`}
            onClick={() => onSortChange('priority')}
            aria-pressed={sortMode === 'priority'}
          >
            Priority &amp; Date
          </button>
        </div>
      </div>

      <div className="filter-row secondary">
        <div className="toggle-group" role="group" aria-label="Experience level filter">
          <button
            type="button"
            className={`toggle-btn ${internFresherEntryOnly ? 'active' : ''}`}
            onClick={() => onLevelToggle(true)}
            aria-pressed={internFresherEntryOnly}
          >
            Intern, Fresher &amp; Entry
          </button>
          <button
            type="button"
            className={`toggle-btn ${!internFresherEntryOnly ? 'active' : ''}`}
            onClick={() => onLevelToggle(false)}
            aria-pressed={!internFresherEntryOnly}
          >
            All Eligible
          </button>
        </div>

        <div className="toggle-group" role="group" aria-label="Date posted filter">
          {DATE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              className={`toggle-btn ${dateFilter === option.value ? 'active' : ''}`}
              onClick={() => onDateChange(option.value)}
              aria-pressed={dateFilter === option.value}
            >
              {option.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className={`chip ${onlyNew ? 'active-new' : ''}`}
          onClick={() => onOnlyNewToggle(!onlyNew)}
          aria-pressed={onlyNew}
          title="Show only jobs added within the last 48 hours"
        >
          New Only{typeof newCount === 'number' && !onlyNew ? ` (${newCount})` : ''}
        </button>

        <div className="toggle-group" role="group" aria-label="Location filter">
          <button
            type="button"
            className={`toggle-btn ${locationFilter === 'all' ? 'active' : ''}`}
            onClick={() => onLocationChange('all')}
            aria-pressed={locationFilter === 'all'}
          >
            India + Worldwide
          </button>
          <button
            type="button"
            className={`toggle-btn ${locationFilter === 'india' ? 'active' : ''}`}
            onClick={() => onLocationChange('india')}
            aria-pressed={locationFilter === 'india'}
          >
            India Only
          </button>
        </div>
      </div>
    </section>
  );
}
