/**
 * Match-level helpers for the Defenders Corner tab and the defender badges, so both read the same
 * rules. A player counts as a defender only in matches where they were listed at one of the
 * defender positions (GK, CB, LB, RB by default).
 */

export const DEFAULT_DEFENDER_POSITIONS = ["GK", "CB", "LB", "RB"];

/** True when `positionStr` is exactly one of the defensive positions. */
export const isDefenderPosition = (positionStr, defenderPositions = DEFAULT_DEFENDER_POSITIONS) => {
  if (!positionStr) return false;
  return defenderPositions.includes(positionStr.toUpperCase().trim());
};

/** A played, non-cancelled, non-tournament match; before 2026 only backfilled sheets have full lineups. */
export const isValidTrackerMatch = (match, year) => {
  if (!match?.matchPlayed || match.matchCancelled) return false;
  if (match.isTournament) return false;
  if (parseInt(year, 10) < 2026 && !match.isBackfilled) return false;
  return true;
};

export const getWinningTeam = (scoreline) => {
  if (!scoreline || typeof scoreline !== 'object') return null;
  const teams = Object.keys(scoreline);
  if (teams.length !== 2) return null;
  const [team1, team2] = teams;
  const score1 = scoreline[team1] || 0;
  const score2 = scoreline[team2] || 0;
  if (score1 > score2) return team1;
  if (score2 > score1) return team2;
  return 'DRAW';
};

export const getPlayersFromAttendance = (attendance) => {
  if (!attendance || typeof attendance !== 'object') return [];
  const players = [];
  Object.entries(attendance).forEach(([team, teamPlayers]) => {
    if (Array.isArray(teamPlayers)) {
      teamPlayers.forEach(player => {
        if (player && player.name) {
          players.push({ ...player, team });
        }
      });
    }
  });
  return players;
};

export const isTrackablePlayer = (name) => {
  if (!name) return false;
  if (name === 'Others') return false;
  if (/\+\d+$/.test(name)) return false;
  return true;
};

/**
 * Per-defender stats over valid matches, only for players with at least `minMatches` defender
 * appearances. `avgConceded` is goals conceded per match played in defence (lower is better).
 */
export const buildDefenderStats = (matches, { minMatches = 5, defenderPositions = DEFAULT_DEFENDER_POSITIONS } = {}) => {
  const playerStats = {};

  matches.forEach(match => {
    const players = getPlayersFromAttendance(match.attendance);
    const winningTeam = getWinningTeam(match.scoreline);
    const isDraw = winningTeam === 'DRAW';
    
    players.forEach(player => {
      if (!isTrackablePlayer(player.name)) return;
      // Only consider this player if they played a defensive position in THIS match
      if (!isDefenderPosition(player.position, defenderPositions)) return;

      const team = player.team;
      const oppTeam = Object.keys(match.scoreline).find(t => t !== team);
      const goalsConceded = oppTeam ? (match.scoreline[oppTeam] || 0) : 0;
      const isWin = winningTeam === team;
      const isLoss = !isDraw && !isWin;

      if (!playerStats[player.name]) {
        playerStats[player.name] = {
          name: player.name,
          matches: 0,
          wins: 0,
          draws: 0,
          losses: 0,
          goals: 0,
          ownGoals: 0,
          goalsConceded: 0,
          positions: {},
        };
      }

      playerStats[player.name].matches += 1;
      playerStats[player.name].goals += player.goals || 0;
      playerStats[player.name].ownGoals += player.ownGoals || 0;
      playerStats[player.name].goalsConceded += goalsConceded;
      if (isWin) playerStats[player.name].wins += 1;
      if (isDraw) playerStats[player.name].draws += 1;
      if (isLoss) playerStats[player.name].losses += 1;
      
      // Track positions played
      const pos = player.position?.toUpperCase() || 'DEF';
      playerStats[player.name].positions[pos] = (playerStats[player.name].positions[pos] || 0) + 1;
    });
  });

  return Object.values(playerStats)
    .filter(p => p.matches >= minMatches)
    .map(p => {
      // Get most played position
      const posEntries = Object.entries(p.positions);
      const mainPos = posEntries.length > 0 
        ? posEntries.sort((a, b) => b[1] - a[1])[0][0]
        : 'DEF';
      
      return {
        ...p,
        position: mainPos,
        avgConceded: p.matches > 0 ? (p.goalsConceded / p.matches).toFixed(2) : 0,
        winPct: p.matches > 0 ? ((p.wins / p.matches) * 100).toFixed(1) : 0,
        goalsPerMatch: p.matches > 0 ? (p.goals / p.matches).toFixed(2) : 0,
      };
    });
};
