import { getPlayerImage } from "../../utils/playerImages";
import { getDisplayName } from "../../utils/playerDisplayName";
import { profileFilledCount } from "../../utils/member-profile.js";
import "./PlayerCards.css";

const DETAILS = [
  { key: "favouriteClub", icon: "🏟️", label: "Club" },
  { key: "footballHero", icon: "🐐", label: "Hero" },
  { key: "celebration", icon: "🕺", label: "Celebration" },
  { key: "superpower", icon: "⚡", label: "Superpower" },
];

/**
 * One player's card: photo, name, the optional profile details when filled in, and (when given)
 * the season stats. `profile` uses the form shape (rowToProfile); `stats` is { goals, matches }.
 */
export const PlayerProfileCard = ({ name, profile, stats = null, isMe = false, children = null }) => {
  const filled = profileFilledCount(profile) > 0;

  return (
    <article className={`profile-card${isMe ? " is-me" : ""}`}>
      <div className="profile-card__photo">
        <img src={getPlayerImage(name)} alt={name} loading="lazy" />
        {profile?.shirtNumber ? <span className="profile-card__number">#{profile.shirtNumber}</span> : null}
        {isMe ? <span className="profile-card__you">YOU</span> : null}
      </div>

      <div className="profile-card__body">
        <h3 className="profile-card__name">{getDisplayName(name)}</h3>
        {profile?.nickname ? <p className="profile-card__nickname">“{profile.nickname}”</p> : null}
        {profile?.bestPosition ? (
          <span className="profile-card__position" title="Best position">
            🎯 {profile.bestPosition}
          </span>
        ) : null}

        {filled ? (
          <dl className="profile-card__details">
            {DETAILS.filter(({ key }) => profile?.[key]).map(({ key, icon, label }) => (
              <div key={key} className="profile-card__detail">
                <dt>
                  <span aria-hidden="true">{icon}</span> {label}
                </dt>
                <dd>{profile[key]}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="profile-card__empty">Profile not filled in yet</p>
        )}

        {profile?.bio ? <p className="profile-card__bio">{profile.bio}</p> : null}
      </div>

      {stats ? (
        <div className="profile-card__stats">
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
