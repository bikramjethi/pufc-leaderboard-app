import { formatWhen } from "../../utils/feed.js";

/**
 * Shown in Match Entry when members have saved a lineup for the match being entered.
 * `lineup` is { editorName, updatedAt }; Apply fills in the teams and positions (goals stay for the admin).
 */
export const SavedLineupBanner = ({ lineup, onApply }) => (
  <div className="info-message">
    📝 A lineup was saved for this match (last edited by {lineup.editorName ?? "PUFC admin"} {formatWhen(lineup.updatedAt)}).{" "}
    <button type="button" className="btn btn-secondary" onClick={onApply}>
      Apply lineup
    </button>{" "}
    It fills in the teams and positions only. Enter the score and goals as usual; the lineup is removed once the match is saved.
  </div>
);
