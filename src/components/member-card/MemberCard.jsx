import { useMemo } from "react";
import { PlayerModal } from "../player-modal";
import { MilestonesSection } from "./MilestonesSection.jsx";
import { findMemberPlayer } from "../../utils/member-match.js";
import { sumCareerTotals } from "../../utils/member-milestones.js";

/**
 * "My Card": the member's own player card, opened from the header greeting. It is the regular
 * player card (stats, season history, career totals) for the logged-in member's player, with
 * the member-only sections added on top.
 */
export const MemberCard = ({ memberName, players, allSeasonData, isAllTime, onClose }) => {
  const player = findMemberPlayer(players, allSeasonData, memberName);
  const careerTotals = useMemo(
    () => sumCareerTotals(allSeasonData, memberName),
    [allSeasonData, memberName]
  );
  if (!player) return null;

  return (
    <PlayerModal
      player={player}
      allSeasonData={allSeasonData}
      isAllTime={isAllTime}
      extraSections={<MilestonesSection careerTotals={careerTotals} />}
      onClose={onClose}
    />
  );
};
