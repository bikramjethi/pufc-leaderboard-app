import { PlayerModal } from "../player-modal";
import { findMemberPlayer } from "../../utils/member-match.js";

/**
 * "My Card": the member's own player card, opened from the header greeting. It is the regular
 * player card (stats, season history, career totals) for the logged-in member's player.
 */
export const MemberCard = ({ memberName, players, allSeasonData, isAllTime, onClose }) => {
  const player = findMemberPlayer(players, allSeasonData, memberName);
  if (!player) return null;

  return (
    <PlayerModal
      player={player}
      allSeasonData={allSeasonData}
      isAllTime={isAllTime}
      onClose={onClose}
    />
  );
};
