import { getPlayerPhotoUrl } from "../../services/supabase/data";
import { authorName, authorPhoto, avatarHue, initials } from "../../utils/feed.js";

/**
 * The author's profile photo in a circle, or their initials on a colour that stays the same for
 * that person. `row` is a thread or message row with its `author` embedded; `size` is in px.
 */
export const FeedAvatar = ({ row, size = 36 }) => {
  const name = authorName(row);
  const url = getPlayerPhotoUrl(authorPhoto(row));
  const style = { width: size, height: size, fontSize: Math.round(size * 0.4) };
  return url ? (
    <img className="feed__avatar" src={url} alt="" loading="lazy" style={style} />
  ) : (
    <span
      className="feed__avatar feed__avatar--initials"
      style={{ ...style, background: `hsl(${avatarHue(name)} 55% 42%)` }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
};
