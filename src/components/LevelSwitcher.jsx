import { LEVELS } from '../data/levels';

export default function LevelSwitcher({
  level,
  onSelect,
  ariaLabel,
  className,
  compact = false,
  mobile = false,
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={className}
      style={{
        display: 'inline-flex',
        background: mobile ? 'rgba(15, 23, 42, 0.9)' : 'rgba(10, 15, 30, 0.65)',
        padding: mobile || compact ? 3 : 4,
        borderRadius: mobile || compact ? 12 : 14,
        border: '1px solid var(--border-subtle)',
        gap: mobile || compact ? 2 : 4,
        flexShrink: 0,
      }}
    >
      {Object.values(LEVELS).map((lvl) => {
        const isSelected = level === lvl.id;
        return (
          <button
            key={lvl.id}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelect(lvl.id)}
            style={{
              minHeight: mobile ? 44 : undefined,
              minWidth: mobile ? (compact ? 40 : 44) : undefined,
              padding: mobile
                ? compact
                  ? '6px 8px'
                  : '6px 10px'
                : compact
                  ? '5px 11px'
                  : '7px 16px',
              borderRadius: mobile || compact ? 9 : 10,
              border: 'none',
              cursor: 'pointer',
              fontWeight: 800,
              fontSize: mobile ? '0.84rem' : compact ? '0.8rem' : '0.88rem',
              background: isSelected ? lvl.accent : 'transparent',
              color: isSelected ? '#08101e' : 'var(--text-muted)',
              transition: 'all 0.16s ease',
            }}
          >
            {lvl.label}
          </button>
        );
      })}
    </div>
  );
}
