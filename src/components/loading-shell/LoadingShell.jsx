import "./LoadingShell.css";

/**
 * Generic skeleton shown while live data is being fetched, so a tab never
 * flashes stale/bundled data before swapping to the real thing. Sized via
 * minHeight to roughly match the content it's replacing, so nothing jumps
 * once the real content mounts.
 *
 * @param {object} props
 * @param {string} [props.label] - Short caption under the skeleton bars.
 * @param {number} [props.rows] - Number of skeleton bars to render.
 * @param {number|string} [props.minHeight] - CSS min-height for the shell.
 */
export const LoadingShell = ({ label = "Loading latest data...", rows = 4, minHeight = 220 }) => {
  const barCount = Math.max(1, rows);
  return (
    <div
      className="loading-shell"
      style={{ minHeight }}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="loading-shell__bars">
        {Array.from({ length: barCount }).map((_, i) => (
          <div
            key={i}
            className="loading-shell__bar"
            style={{ width: `${85 - i * 10}%` }}
          />
        ))}
      </div>
      <span className="loading-shell__label">{label}</span>
    </div>
  );
};
