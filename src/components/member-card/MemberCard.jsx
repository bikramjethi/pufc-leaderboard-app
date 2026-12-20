import { useMemo } from "react";
import { PlayerModal } from "../player-modal";
import { ChaseSection } from "./ChaseSection.jsx";
import { SinceVisitSection } from "./SinceVisitSection.jsx";
import { MilestonesSection } from "./MilestonesSection.jsx";
import { findMemberPlayer } from "../../utils/member-match.js";
import { getChase } from "../../utils/member-chase.js";
import { sumCareerTotals } from "../../utils/member-milestones.js";

/**
 * "My Card": the member's own player card, opened from the header greeting. It is the regular
 * player card (stats, season history, career totals) for the logged-in member's player, with
 * the member-only sections added on top.
 */
export const MemberCard = ({ memberName, players, allSeasonData, isAllTime, selectedYear, sinceVisit, onClose }) => {
  const player = findMemberPlayer(players, allSeasonData, memberName);
  const careerTotals = useMemo(
    () => sumCareerTotals(allSeasonData, memberName),
    [allSeasonData, memberName]
  );
  const chase = useMemo(() => getChase(players, memberName, "goals"), [players, memberName]);
  if (!player) return null;

  return (
    <PlayerModal
      player={player}
      allSeasonData={allSeasonData}
      isAllTime={isAllTime}
      extraSections={
        <>
          <SinceVisitSection diff={sinceVisit} />
          <ChaseSection chase={chase} seasonLabel={isAllTime ? "All-time" : selectedYear} />
          <MilestonesSection careerTotals={careerTotals} />
        </>
      }
      onClose={onClose}
    />
  );
};
