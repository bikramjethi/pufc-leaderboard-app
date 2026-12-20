import { calculateMultiSeasonMVP, MVP_WEIGHTS } from "./position-weights.js";

/** Players need at least this many matches (across the chosen seasons) to be ranked. */
export const MVP_MIN_MATCHES = 10;

/**
 * MVP ranking over one or more seasons, best first. Shared by the MVP Leaderboard tab and the MVP
 * badges so both always agree.
 *
 * @param seasons        season keys to include
 * @param getSeasonRows  (season) => stats leaderboard rows for that season (or undefined)
 * @returns {{ ranked: object[], totalPlayers: number }}
 */
export const buildMvpRanking = ({ seasons, getSeasonRows }) => {
  const seasonsToUse = seasons;

  
  // Step 1: Collect per-season stats for each player
  // This allows us to properly weight goals based on position in EACH season
  const playerSeasonStats = {}; // { playerName: { season: seasonStats } }
  
  seasonsToUse.forEach(year => {
    const yearData = getSeasonRows(year);
    if (!yearData) return;
    
    yearData.forEach(player => {
      // Skip "Others"
      if (player.name === 'Others') return;
      
      if (!playerSeasonStats[player.name]) {
        playerSeasonStats[player.name] = {};
      }
      
      // Get position string from array
      const positionStr = Array.isArray(player.position) 
        ? player.position.join('/') 
        : player.position || 'ALL';
      
      // Store this season's stats with position-specific weighting
      playerSeasonStats[player.name][year] = {
        season: year,
        matches: player.matches || 0,
        wins: player.wins || 0,
        draws: player.draws || 0,
        losses: player.losses || 0,
        goals: player.goals || 0,
        cleanSheets: player.cleanSheets || 0,
        hatTricks: player.hatTricks || 0,
        ownGoals: player.ownGoals || 0,
        position: positionStr,
      };
    });
  });
  
  // Step 2: Aggregate per-season stats using the intelligent algorithm
  const aggregatedStats = {};
  
  Object.entries(playerSeasonStats).forEach(([playerName, bySeason]) => {
    const seasonStatsArray = Object.values(bySeason);
    
    // Use the intelligent multi-season aggregation
    const aggregated = calculateMultiSeasonMVP(seasonStatsArray);
    
    if (aggregated && aggregated.matches >= MVP_MIN_MATCHES) {
      aggregatedStats[playerName] = {
        ...aggregated,
        name: playerName,
      };
    }
  });
  
  // Step 3: Find max matches for attendance normalization
  const maxMatches = Math.max(...Object.values(aggregatedStats).map(p => p.matches), 1);
  
  // Step 4: Calculate MVP scores using updated weights
  // Weights: Win Rate (40%), Weighted Goals/Match (30%), Attendance (30%), Clean Sheets (+5 per CS)
  const ranked = Object.values(aggregatedStats)
    .map(data => {
      const attendancePct = (data.matches / maxMatches) * 100;
      
      // Normalize weighted goals per match (assume 4.0 is exceptional, scale to 0-100)
      // Using 4.0 instead of 2.0 to prevent high-scoring players from being capped
      const normalizedGoals = Math.min(data.weightedGoalsPerMatch / 4.0 * 100, 100);
      
      // Calculate MVP score with updated weights
      const mvpScore = (
        (data.winPct * MVP_WEIGHTS.WIN_RATE) +
        (normalizedGoals * MVP_WEIGHTS.WEIGHTED_GOALS) +
        (attendancePct * MVP_WEIGHTS.ATTENDANCE) +
        (data.cleanSheets * MVP_WEIGHTS.CLEAN_SHEET_BONUS) +  // Bonus points per clean sheet
        (data.hatTricks * MVP_WEIGHTS.HAT_TRICK_BONUS) -
        (data.ownGoals * MVP_WEIGHTS.OWN_GOAL_PENALTY)
      );
      
      // Build position breakdown string for multi-season players
      let positionDisplay = data.displayPosition;
      let positionDetails = null;
      
      if (data.isMultiPosition && data.seasonContributions) {
        // Show breakdown of positions by season with games played
        positionDetails = data.seasonContributions
          .filter(s => s.matches > 0)
          .map(s => `${s.season}: ${s.position} (${s.matches}G, ${s.posWeight.toFixed(1)}x)`)
          .join(' | ');
      }
      
      return {
        name: data.name,
        matches: data.matches,
        wins: data.wins,
        draws: data.draws,
        losses: data.losses,
        goals: data.goals,
        weightedGoals: data.weightedGoals.toFixed(1),
        cleanSheets: data.cleanSheets,
        hatTricks: data.hatTricks,
        ownGoals: data.ownGoals,
        position: positionDisplay,
        positionDetails,
        isMultiPosition: data.isMultiPosition,
        effectiveMultiplier: data.effectiveMultiplier.toFixed(2),
        winPct: data.winPct.toFixed(1),
        attendancePct: attendancePct.toFixed(1),
        goalsPerMatch: data.goalsPerMatch.toFixed(2),
        weightedGPM: data.weightedGoalsPerMatch.toFixed(2),
        cleanSheetPct: data.cleanSheetPct.toFixed(1),
        mvpScore: mvpScore.toFixed(1),
        // Season breakdown for tooltip/details
        seasonBreakdown: data.seasonContributions,
      };
    })
    .sort((a, b) => parseFloat(b.mvpScore) - parseFloat(a.mvpScore));
  

  return { ranked, totalPlayers: Object.keys(playerSeasonStats).length };
};
