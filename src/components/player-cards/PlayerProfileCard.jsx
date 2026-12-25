import { roleLabel } from "../../utils/player-roles.js";
import { getPlayerImage } from "../../utils/playerImages";
import { getPlayerPhotoUrl } from "../../services/supabase/data";
import { getDisplayName } from "../../utils/playerDisplayName";
import { PROFILE_FIELDS, profileCompletion, profileFilledCount } from "../../utils/member-profile.js";
import { MemberName } from "../member-highlight";
import { PlayerBadges } from "../player-badges/PlayerBadges.jsx";
import "./PlayerCards.css";

// Every field with a cardLabel is listed on the card (see PROFILE_FIELDS). The basics sit on the
// card itself; the rest are tucked under a "More about ..." drop-down so the grid stays compact.
const DETAILS = PROFILE_FIELDS.filter((field) => field.cardLabel);
const BASIC_DETAILS = DETAILS.filter((field) => field.group === "basics");
const MORE_DETAILS = DETAILS.filter((field) => field.group !== "basics");

// "a,b,c" typed without spaces has no break points; allow a line break after each comma.
const breakAfterCommas = (text) => (typeof text === "string" ? text.replace(/,(?=\S)/g, ",\u200b") : text);

const DetailList = ({ fields, profile }) => (
  <dl className="profile-card__details">
    {fields
      .filter(({ key }) => profile?.[key])
      .map(({ key, icon, cardLabel, type, multiline }) => (
        <div key={key} className={`profile-card__detail${multiline ? " profile-card__detail--stacked" : ""}`}>
          <dt>
            <span aria-hidden="true">{icon}</span> {cardLabel}
          </dt>
          <dd>{type === "player" ? <MemberName name={profile[key]} /> : breakAfterCommas(profile[key])}</dd>
        </div>
      ))}
  </dl>
);

/**
 * One player's card: photo, name, the optional profile details when filled in, and (when given)
 * the career stats. `profile` uses the form shape (rowToProfile); `stats` is { goals, matches } over all seasons.
 * `photo` ({ path, version }) is an uploaded profile photo; without one the default picture shows.
 * `badges` come from buildPlayerBadges and show even when the profile is empty.
 * `role` ({ position, playerType }) is the player's official position; it replaces the free-text best position.
 * `expanded` opens the "More about ..." section by default.
 */
export const PlayerProfileCard = ({
  name,
  profile,
  photo = null,
  stats = null,
  isMe = false,
  expanded = false,
  badges = [],
  role = null,
  children = null,
}) => {
  const filled = profileFilledCount(profile) > 0;
  const complete = profileCompletion(profile, photo).complete; // 100%: gold frame
  const hasMore = MORE_DETAILS.some(({ key }) => profile?.[key]);

  return (
    <article className={`profile-card${isMe ? " is-me" : ""}${complete ? " is-complete" : ""}`}>
      <div className="profile-card__photo">
        <img src={getPlayerPhotoUrl(photo) || getPlayerImage(name)} alt={name} loading="lazy" />
        {profile?.shirtNumber ? <span className="profile-card__number">#{profile.shirtNumber}</span> : null}
        {isMe ? <span className="profile-card__you">YOU</span> : null}
      </div>

      <div className="profile-card__body">
        <h3 className="profile-card__name">{getDisplayName(name)}</h3>
        {profile?.nickname ? <p className="profile-card__nickname">“{profile.nickname}”</p> : null}
        {role?.position ? (
          <span className="profile-card__position" title="Position">
            🎯 {roleLabel(role.position, role.playerType)}
          </span>
        ) : profile?.bestPosition ? (
          <span className="profile-card__position" title="Best position">
            🎯 {profile.bestPosition}
          </span>
        ) : null}

        <PlayerBadges badges={badges} />

        {filled ? <DetailList fields={BASIC_DETAILS} profile={profile} /> : (
          <p className="profile-card__empty">Profile not filled in yet</p>
        )}

        {profile?.bio ? <p className="profile-card__bio">{profile.bio}</p> : null}

        {hasMore ? (
          <details className="profile-card__more" open={expanded}>
            <summary>More about {getDisplayName(name)}</summary>
            <DetailList fields={MORE_DETAILS} profile={profile} />
          </details>
        ) : null}
      </div>

      {stats ? (
        <div className="profile-card__stats" title="All seasons combined">
          <span>
            <strong>{stats.goals}</strong> goals
          </span>
          <span>
            <strong>{stats.matches}</strong> games
          </span>
        </div>
      ) : null}
      {children}
    </article>
  );
};
