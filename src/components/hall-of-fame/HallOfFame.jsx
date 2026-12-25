import { useMemo } from "react";
import { config } from "../../leaderboard-config.js";
import { usePlayerPhotos } from "../../hooks/usePlayerPhotos.js";
import { useIsMember } from "../../context/member-context.js";
import { MemberName } from "../member-highlight";
import hallOfFameData from "./hall-of-fame.json";
import "./HallOfFame.css";

const HofCardShell = ({ name, children }) => {
  const isMe = useIsMember(name);
  return <div className={`hof-card${isMe ? " member-row-highlight" : ""}`}>{children}</div>;
};

export const HallOfFame = () => {
  const photoFor = usePlayerPhotos();
  // Sort by induction year (newest first), then by name
  const sortedPlayers = useMemo(() => {
    return [...hallOfFameData].sort((a, b) => {
      if (b.inductionYear !== a.inductionYear) {
        return b.inductionYear - a.inductionYear;
      }
      return a.name.localeCompare(b.name);
    });
  }, []);

  // Hooks above must run on every render, so the disabled check comes after them.
  if (!config.HALL_OF_FAME?.enabled) {
    return null;
  }

  return (
    <div className="hall-of-fame">
      <div className="hof-header">
        <div className="hof-title">
          <h2>🏆 Hall of Fame</h2>
          <p className="hof-subtitle">Club Legends and Distinguished Players</p>
        </div>
      </div>

      {sortedPlayers.length === 0 ? (
        <div className="hof-empty">
          <p>No Hall of Fame members yet.</p>
        </div>
      ) : (
        <div className="hof-grid">
          {sortedPlayers.map((player) => (
            <HofCardShell key={`${player.name}-${player.inductionYear}`} name={player.name}>
              {/* Card Header with Image */}
              <div className="hof-card-header">
                <div className="hof-card-image-container">
                  <img
                    src={photoFor(player.name)}
                    alt={player.name}
                    className="hof-card-image"
                  />
                  <div className="hof-card-image-overlay"></div>
                </div>
                <div className="hof-card-badge">
                  <span className="hof-badge-icon">⭐</span>
                  <span className="hof-badge-year">{player.inductionYear}</span>
                </div>
              </div>

              {/* Card Content */}
              <div className="hof-card-content">
                <h3 className="hof-card-name">
                  <MemberName name={player.name}>{player.name}</MemberName>
                </h3>
                
                {player.position && (
                  <div className="hof-card-position">
                    <span className="hof-position-label">Position:</span>
                    <span className="hof-position-value">{player.position}</span>
                  </div>
                )}

                {player.achievements && player.achievements.length > 0 && (
                  <div className="hof-card-achievements">
                    <h4 className="hof-achievements-title">Achievements</h4>
                    <ul className="hof-achievements-list">
                      {player.achievements.map((achievement, idx) => (
                        <li key={idx} className="hof-achievement-item">
                          <span className="hof-achievement-icon">✓</span>
                          <span>{achievement}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {player.description && (
                  <div className="hof-card-description">
                    <p>{player.description}</p>
                  </div>
                )}
              </div>
            </HofCardShell>
          ))}
        </div>
      )}
    </div>
  );
};

