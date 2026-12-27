const ROLE_OPTIONS = [
  { value: 'all', label: 'All Roles' },
  { value: 'react', label: 'React' },
  { value: 'node', label: 'Node' },
  { value: 'mern', label: 'MERN' },
  { value: 'full stack', label: 'Full-stack' },
  { value: 'frontend', label: 'Frontend' },
  { value: 'backend', label: 'Backend' },
];

export default function FilterBar({
  roleFilter,
  onRoleChange,
  internFresherEntryOnly,
  onLevelToggle,
  locationFilter,
  onLocationChange,
  onRefresh,
  loading,
  cooldownSeconds,
}) {
  const refreshDisabled = loading || cooldownSeconds > 0;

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

        <button
          type="button"
          className="refresh-btn"
          onClick={onRefresh}
          disabled={refreshDisabled}
          title={
            cooldownSeconds > 0
              ? `Please wait ${cooldownSeconds}s before refreshing again to respect Himalayas rate limits.`
              : 'Fetch fresh listings from Himalayas'
          }
        >
          {loading
            ? 'Loading...'
            : cooldownSeconds > 0
              ? `Refresh (${cooldownSeconds}s)`
              : 'Refresh'}
        </button>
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
