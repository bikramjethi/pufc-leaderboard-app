import { splitMentions } from "../../utils/feed-mentions.js";

/** The message text with the tagged names highlighted. `mentions` is [{ player_id, player_name }] from the database. */
export const MessageBody = ({ body, mentions }) => (
  <p className="feed__body">
    {splitMentions(body, mentions).map((piece, position) =>
      piece.mention ? (
        <span key={position} className="feed__mention">
          {piece.text}
        </span>
      ) : (
        piece.text
      )
    )}
  </p>
);
