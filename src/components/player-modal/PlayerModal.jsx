import { useEffect } from "react";
import { usePlayerPhotos } from "../../hooks/usePlayerPhotos.js";
import { DEFAULT_STATS_LEADERBOARD_COLUMNS } from "../../utils/stats-leaderboard-columns.js";

export const PlayerModal = ({
  player,
  allSeasonData,
  isAllTime = false,
  columnVisibility = DEFAULT_STATS_LEADERBOARD_COLUMNS,
  hasOwnGoalsData = false,
  extraSections = null,
  onClose,
}) => {
  const photoFor = usePlayerPhotos();
  // Close on Escape key
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  if (!player) return null;

  const isVisible = (configKey) => columnVisibility?.[configKey] !== false;

  const handleOverlayClick = (e) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  // Calculate derived stats
  const totalMatches = player.matches || 0;
  const goalsPerMatch = totalMatches > 0 ? (player.goals / totalMatches).toFixed(2) : "0.00";
  const winRate = totalMatches > 0 ? ((player.wins / totalMatches) * 100).toFixed(0) : 0;

  // Get player history across seasons
  const getPlayerHistory = () => {
    if (!allSeasonData) return [];
    
    return Object.entries(allSeasonData)
      .map(([year, players]) => {
        const playerData = players.find((p) => p.name === player.name);
        if (!playerData) return null;
        return { year, ...playerData };
      })
      .filter(Boolean)
      .sort((a, b) => b.year - a.year);
  };

  const history = getPlayerHistory();

  // Calculate career totals
  const careerTotals = history.reduce(
    (acc, season) => ({
      matches: acc.matches + (season.matches || 0),
      wins: acc.wins + (season.wins || 0),
      losses: acc.losses + (season.losses || 0),
      draws: acc.draws + (season.draws || 0),
      goals: acc.goals + (season.goals || 0),
      cleanSheets: acc.cleanSheets + (season.cleanSheets || 0),
      hatTricks: acc.hatTricks + (season.hatTricks || 0),
      ownGoals: acc.ownGoals + (season.ownGoals || 0),
    }),
    {
      matches: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      goals: 0,
      cleanSheets: 0,
      hatTricks: 0,
      ownGoals: 0,
    }
  );

  const showOwnGoalsStat = hasOwnGoalsData && isVisible("ownGoals");

  return (
    <div className="modal-overlay" onClick={handleOverlayClick}>
      <div className="player-modal">
        {/* Trading Card Style Header */}
        <div className="modal-card-header">
          {/* Geometric Border Pattern */}
          <div className="card-border-pattern">
            <div className="border-stripe stripe-1"></div>
            <div className="border-stripe stripe-2"></div>
            <div className="border-stripe stripe-3"></div>
          </div>
          
          {/* Player Image Container */}
          <div className="card-image-container">
            <img 
              src={photoFor(player.name)} 
              alt={player.name}
              className="card-player-image"
            />
            {/* Gradient Overlay for text readability */}
            <div className="card-image-gradient"></div>
          </div>
          
          {/* Player Info Overlay */}
          <div className="card-player-info">
            <div className="card-info-content">
              <h2 className="card-player-name">{player.name}</h2>
              {player.position && Array.isArray(player.position) && player.position.length > 0 && (
                <div className="card-position-row">
                  <span className="card-position-label">Position:</span>
                  <span className="card-position-value">{player.position.join(' / ')}</span>
                </div>
              )}
            </div>
            <div className="card-football-icon">⚽</div>
          </div>
          
          {/* Close Button */}
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        {/* Key Stats */}
        <div className="modal-key-stats">
          {isVisible("matchesPlayed") && (
            <div className="key-stat">
              <span className="key-stat-value">{player.matches}</span>
              <span className="key-stat-label">Matches</span>
            </div>
          )}
          {isVisible("wins") && (
            <div className="key-stat">
              <span className="key-stat-value">{player.wins}</span>
              <span className="key-stat-label">Wins</span>
            </div>
          )}
          {isVisible("winPercentage") && (
            <div className="key-stat highlight">
              <span className="key-stat-value">{winRate}%</span>
              <span className="key-stat-label">Win Rate</span>
            </div>
          )}
        </div>

        {extraSections}

        {/* Detailed Stats */}
        <div className="modal-section">
          <h3 className="modal-section-title">{isAllTime ? "Career Stats" : "Season Stats"}</h3>
          <div className="modal-stats-grid">
            {isVisible("goals") && (
              <div className="modal-stat">
                <span className="modal-stat-icon">⚽</span>
                <span className="modal-stat-value">{player.goals}</span>
                <span className="modal-stat-label">Goals</span>
              </div>
            )}
            {isVisible("hatTricks") && (
              <div className="modal-stat">
                <span className="modal-stat-icon">🎩</span>
                <span className="modal-stat-value">{player.hatTricks}</span>
                <span className="modal-stat-label">Hat Tricks</span>
              </div>
            )}
            {isVisible("cleanSheets") && (
              <div className="modal-stat">
                <span className="modal-stat-icon">🧤</span>
                <span className="modal-stat-value">{player.cleanSheets}</span>
                <span className="modal-stat-label">Clean Sheets</span>
              </div>
            )}
            {isVisible("draws") && (
              <div className="modal-stat">
                <span className="modal-stat-icon">🤝</span>
                <span className="modal-stat-value">{player.draws}</span>
                <span className="modal-stat-label">Draws</span>
              </div>
            )}
            {isVisible("losses") && (
              <div className="modal-stat">
                <span className="modal-stat-icon">❌</span>
                <span className="modal-stat-value">{player.losses}</span>
                <span className="modal-stat-label">Losses</span>
              </div>
            )}
            {showOwnGoalsStat && (
              <div className="modal-stat">
                <span className="modal-stat-icon">🥅</span>
                <span className="modal-stat-value">{player.ownGoals || 0}</span>
                <span className="modal-stat-label">Own Goals</span>
              </div>
            )}
            {isVisible("goals") && isVisible("matchesPlayed") && (
              <div className="modal-stat">
                <span className="modal-stat-icon">📊</span>
                <span className="modal-stat-value">{goalsPerMatch}</span>
                <span className="modal-stat-label">Goals/Match</span>
              </div>
            )}
          </div>
        </div>

        {/* Season History */}
        {history.length > 1 && (
          <div className="modal-section">
            <h3 className="modal-section-title">Season History</h3>
            <div className="modal-history">
              {history.map((season) => (
                <div key={season.year} className="history-row">
                  <span className="history-year">{season.year}</span>
                  <span className="history-stats">
                    {[
                      isVisible("matchesPlayed") ? `${season.matches} MP` : null,
                      isVisible("wins") ? `${season.wins}W` : null,
                      isVisible("draws") ? `${season.draws}D` : null,
                      isVisible("losses") ? `${season.losses}L` : null,
                      isVisible("goals") ? `${season.goals}G` : null,
                      isVisible("cleanSheets") ? `${season.cleanSheets}CS` : null,
                      showOwnGoalsStat ? `${season.ownGoals || 0}OG` : null,
                    ]
                      .filter(Boolean)
                      .join(" • ")}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Career Totals (if multiple seasons and not already in All-Time view) */}
        {!isAllTime && history.length > 1 && (
          <div className="modal-section">
            <h3 className="modal-section-title">Career Totals</h3>
            <div className="career-totals">
              {isVisible("matchesPlayed") && <span>{careerTotals.matches} Matches</span>}
              {isVisible("wins") && <span>{careerTotals.wins} Wins</span>}
              {isVisible("draws") && <span>{careerTotals.draws} Draws</span>}
              {isVisible("losses") && <span>{careerTotals.losses} Losses</span>}
              {isVisible("goals") && <span>{careerTotals.goals} Goals</span>}
              {isVisible("cleanSheets") && <span>{careerTotals.cleanSheets} Clean Sheets</span>}
              {isVisible("hatTricks") && <span>{careerTotals.hatTricks} Hat Tricks</span>}
              {showOwnGoalsStat && <span>{careerTotals.ownGoals} Own Goals</span>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

