import { getMilestones } from "../../utils/member-milestones.js";

const NEXT_UP_COUNT = 3;

/** Career milestones: the badge reached in each category, and the closest ones still ahead. */
export const MilestonesSection = ({ careerTotals }) => {
  const { unlocked, next } = getMilestones(careerTotals);
  if (unlocked.length === 0 && next.length === 0) return null;

  return (
    <div className="modal-section member-milestones">
      <h3 className="modal-section-title">Milestones</h3>
      {unlocked.length > 0 && (
        <div className="milestone-badges">
          {unlocked.map((badge) => (
            <span key={badge.key} className="milestone-badge" title={`Career ${badge.noun}`}>
              <span aria-hidden="true">{badge.icon}</span> {badge.step} {badge.noun}
            </span>
          ))}
        </div>
      )}
      {next.length > 0 && (
        <ul className="milestone-next">
          {next.slice(0, NEXT_UP_COUNT).map((item) => (
            <li key={item.key}>
              <span aria-hidden="true">{item.icon}</span>{" "}
              <strong>{item.remaining}</strong> {item.noun} from <strong>{item.step}</strong>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
