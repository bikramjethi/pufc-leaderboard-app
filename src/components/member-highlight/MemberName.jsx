import { useIsMember } from "../../context/member-context.js";
import { getDisplayName } from "../../utils/playerDisplayName.js";

/**
 * A player's name that lights up (gold, bold) when it is the logged-in member's own. Drop it in
 * wherever a player name is printed: `<MemberName name={player.name} />`, or pass `children` to
 * show different text for that player (e.g. a name plus a stat). Everyone else's name is
 * rendered unchanged, so it is safe to use for every name.
 */
export const MemberName = ({ name, children }) => {
  const isMe = useIsMember(name);
  const label = children ?? getDisplayName(name);
  return isMe ? <span className="member-name-highlight">{label}</span> : <>{label}</>;
};
