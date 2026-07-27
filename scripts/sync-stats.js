import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';
import ws from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** First 4-digit year in argv (supports `node sync-stats.js 2026` or `... --2026`). */
function parseYear(argv) {
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (/^\d{4}$/.test(a)) return a;
    const dashYear = /^--(\d{4})$/.exec(a);
    if (dashYear) return dashYear[1];
    const eq = /^--year=(\d{4})$/.exec(a);
    if (eq) return eq[1];
    if ((a === '--year' || a === '-y') && argv[i + 1] && /^\d{4}$/.test(argv[i + 1])) {
      return argv[i + 1];
    }
  }
  return null;
}

const year = parseYear(process.argv);

if (!year) {
  console.error('❌ Please provide a year as an argument.');
  console.error('');
  console.error('   npm:  npm run sync-stats -- 2026');
  console.error('        (the "--" is required so npm forwards 2026 to the script)');
  console.error('');
  console.error('   node: node scripts/sync-stats.js 2026');
  process.exit(1);
}

// Only allow 2026 and beyond
const yearNum = parseInt(year);
if (yearNum < 2026) {
  console.error('');
  console.error('⚠️  WARNING: sync-stats is only configured for 2026 and beyond.');
  console.error('');
  console.error('   The data for previous years (2024, 2025) was collected before we');
  console.error('   implemented per-match tracking with the new attendance structure.');
  console.error('   Running sync-stats on these years would produce incomplete or');
  console.error('   incorrect statistics as the source data is not fully populated.');
  console.error('');
  console.error('   To update leaderboard data for 2024 or 2025, please edit the');
  console.error('   leaderboard JSON files directly:');
  console.error('     - src/data/leaderboard-data/2024.json');
  console.error('     - src/data/leaderboard-data/2025.json');
  console.error('');
  process.exit(1);
}

function formatFetchError(error) {
  const parts = [error?.message || String(error)];
  const cause = error?.cause;
  if (cause?.code) parts.push(`code=${cause.code}`);
  if (cause?.errno) parts.push(`errno=${cause.errno}`);
  if (cause?.message && cause.message !== parts[0]) parts.push(cause.message);
  return parts.join(' — ');
}

if (process.env.USE_SUPABASE_SYNC === 'true') {
  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!supabaseUrl || !serviceRole) {
    console.error('❌ USE_SUPABASE_SYNC=true but SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY is missing.');
    console.error('   Run with: node --env-file=.env scripts/sync-stats.js 2026');
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceRole, {
    auth: { persistSession: false },
    realtime: { transport: ws },
  });

  const { error: pingError } = await supabase.from('weekly_tracker_seasons').select('season_year').limit(1);
  if (pingError) {
    console.error('❌ Could not reach Supabase:', formatFetchError(pingError));
    console.error('');
    console.error('   This is a network/connectivity issue from Node, not bad stats logic.');
    console.error('   Try one of these:');
    console.error('   1. Supabase Dashboard → SQL Editor → select public.refresh_season_stats(2026);');
    console.error('   2. Retry off VPN / corporate Wi‑Fi, or set HTTPS_PROXY if your network requires a proxy.');
    console.error('   3. Save any match in Match Entry (it also calls refresh_season_stats).');
    process.exit(1);
  }

  const { data, error } = await supabase.rpc('refresh_season_stats', { in_season_year: parseInt(year, 10) });
  if (error) {
    console.error('❌ Error running refresh_season_stats RPC:', formatFetchError(error));
    process.exit(1);
  }
  console.log('✅ Supabase stats refresh completed:', data);
  process.exit(0);
}

// File paths
const trackerPath = path.join(__dirname, `../src/data/attendance-data/${year}.json`);
const attendanceLeaderboardPath = path.join(__dirname, `../src/data/attendance-data/leaderboard/${year}.json`);
const mainLeaderboardPath = path.join(__dirname, `../src/data/leaderboard-data/${year}.json`);
const playerProfilesPath = path.join(__dirname, `../src/data/player-profiles.json`);

// Default stats structure for weekend/weekday
const createEmptyStats = () => ({
  matches: 0,
  wins: 0,
  losses: 0,
  draws: 0,
  cleanSheets: 0,
  goals: 0,
  hatTricks: 0,
  ownGoals: 0
});

// Helper function to get all players from attendance object
const getAllPlayersFromAttendance = (attendance) => {
  if (!attendance || typeof attendance !== 'object') return [];
  
  const players = [];
  Object.values(attendance).forEach(teamPlayers => {
    if (Array.isArray(teamPlayers)) {
      teamPlayers.forEach(player => {
        if (player && player.name) {
          players.push(player);
        }
      });
    }
  });
  return players;
};

// Helper function to get all player names from attendance object
const getAllPlayerNames = (attendance) => {
  return getAllPlayersFromAttendance(attendance).map(p => p.name);
};

// Helper function to determine winning team from scoreline
const getWinningTeam = (scoreline) => {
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

// Helper function to find which team a player is on
const getPlayerTeam = (attendance, playerName) => {
  if (!attendance || typeof attendance !== 'object') return null;
  
  for (const [team, players] of Object.entries(attendance)) {
    if (Array.isArray(players)) {
      const found = players.find(p => p.name === playerName);
      if (found) return team;
    }
  }
  return null;
};

// Helper function to get player data from attendance
const getPlayerFromAttendance = (attendance, playerName) => {
  if (!attendance || typeof attendance !== 'object') return null;
  
  for (const players of Object.values(attendance)) {
    if (Array.isArray(players)) {
      const found = players.find(p => p.name === playerName);
      if (found) return found;
    }
  }
  return null;
};

try {
  // Read all necessary files
  const trackerData = JSON.parse(fs.readFileSync(trackerPath, 'utf8'));
  const attendanceLeaderboard = JSON.parse(fs.readFileSync(attendanceLeaderboardPath, 'utf8'));
  const mainLeaderboard = JSON.parse(fs.readFileSync(mainLeaderboardPath, 'utf8'));
  const playerProfiles = JSON.parse(fs.readFileSync(playerProfilesPath, 'utf8'));

  console.log(`📊 Local JSON mode — reading ${trackerPath}`);
  console.log(`   (Does not read or write Supabase. For live DB stats use: npm run sync-stats:supabase:${year})`);

  // Get played matches only (exclude tournaments — matches Supabase refresh_season_stats)
  const playedMatches = trackerData.matches.filter(
    (m) => m.matchPlayed && !m.matchCancelled && !m.isTournament
  );

  console.log(`📊 Processing ${playedMatches.length} played matches for ${year}...`);

  // Initialize stats maps
  const attendanceStats = new Map();
  const leaderboardStats = new Map();

  // Process each played match
  playedMatches.forEach((match) => {
    const isMidweek = match.day === 'Midweek';
    const isWeekend = match.day === 'Weekend';
    const winningTeam = getWinningTeam(match.scoreline);
    const isDraw = winningTeam === 'DRAW';

    // Get all player names from the new attendance structure
    const playerNames = getAllPlayerNames(match.attendance);

    // Process attendance
    playerNames.forEach((playerName) => {
      if (!attendanceStats.has(playerName)) {
        attendanceStats.set(playerName, {
          midweekGames: 0,
          weekendGames: 0,
          totalGames: 0,
        });
      }
      const stats = attendanceStats.get(playerName);
      if (isMidweek) stats.midweekGames++;
      if (isWeekend) stats.weekendGames++;
      stats.totalGames++;
    });

    // Process leaderboard stats
    playerNames.forEach((playerName) => {
      if (!leaderboardStats.has(playerName)) {
        leaderboardStats.set(playerName, {
          // Overall stats
          matches: 0,
          wins: 0,
          losses: 0,
          draws: 0,
          goals: 0,
          hatTricks: 0,
          cleanSheets: 0,
          ownGoals: 0,
          // Weekend and weekday stats
          weekendStats: createEmptyStats(),
          weekdayStats: createEmptyStats(),
        });
      }
      const stats = leaderboardStats.get(playerName);
      const periodStats = isWeekend ? stats.weekendStats : stats.weekdayStats;
      
      // Update match counts
      stats.matches++;
      periodStats.matches++;

      // Determine result based on team and scoreline
      const playerTeam = getPlayerTeam(match.attendance, playerName);
      const isWinner = playerTeam === winningTeam;
      const isLoser = !isDraw && !isWinner;
      
      if (isDraw) {
        stats.draws++;
        periodStats.draws++;
      } else if (isWinner) {
        stats.wins++;
        periodStats.wins++;
      } else if (isLoser) {
        stats.losses++;
        periodStats.losses++;
      }

      // Get player data from attendance
      const playerData = getPlayerFromAttendance(match.attendance, playerName);
      
      if (playerData) {
        // Count goals from player data
        const matchGoals = playerData.goals || 0;
        stats.goals += matchGoals;
        periodStats.goals += matchGoals;
        
        // Hat trick is 3+ goals in a single match
        if (matchGoals >= 3) {
          stats.hatTricks++;
          periodStats.hatTricks++;
        }

        // Count clean sheets from player data
        if (playerData.cleanSheet) {
          stats.cleanSheets++;
          periodStats.cleanSheets++;
        }

        // Count own goals from player data
        const matchOwnGoals = playerData.ownGoals || 0;
        stats.ownGoals += matchOwnGoals;
        periodStats.ownGoals += matchOwnGoals;
      }
    });
  });

  // Update attendance leaderboard
  const summary = {
    totalGames: playedMatches.length,
    midweekGames: playedMatches.filter(m => m.day === 'Midweek').length,
    weekendGames: playedMatches.filter(m => m.day === 'Weekend').length,
  };

  attendanceLeaderboard.summary = summary;

  // Create a map of existing players by name
  const existingAttendancePlayers = new Map();
  attendanceLeaderboard.players.forEach((player) => {
    existingAttendancePlayers.set(player.name, player);
  });

  // Update existing players and add new ones
  attendanceStats.forEach((stats, playerName) => {
    let player = existingAttendancePlayers.get(playerName);

    if (!player) {
      // New player - need to determine category
      // Check if player exists in player profiles
      const profile = playerProfiles.find(p => p.name === playerName);
      let category = 'Others';
      
      if (profile) {
        if (profile.groupAvailibility === 'ALLGAMES') category = 'ALLGAMES';
        else if (profile.groupAvailibility === 'WEEKEND') category = 'WEEKEND';
        else if (profile.groupAvailibility === 'MIDWEEK') category = 'MIDWEEK';
      }

      // Find max sno in the category
      const categoryPlayers = attendanceLeaderboard.players.filter(p => p.category === category);
      const maxSno = categoryPlayers.length > 0 
        ? Math.max(...categoryPlayers.map(p => p.sno))
        : 0;

      player = {
        category: category,
        sno: maxSno + 1,
        name: playerName,
        midweekGames: 0,
        weekendGames: 0,
        totalGames: 0,
        midweekPercentage: 0,
        weekendPercentage: 0,
        totalPercentage: 0,
        games2024: 0, // New player, no 2024 data
        difference: null,
        notes: null,
      };
      attendanceLeaderboard.players.push(player);
      existingAttendancePlayers.set(playerName, player);
      console.log(`  ➕ Added new player to attendance leaderboard: ${playerName} (${category})`);
    }

    // Update stats
    player.midweekGames = stats.midweekGames;
    player.weekendGames = stats.weekendGames;
    player.totalGames = stats.totalGames;

    // Calculate percentages
    player.midweekPercentage = summary.midweekGames > 0
      ? Math.round((player.midweekGames / summary.midweekGames) * 100)
      : 0;
    player.weekendPercentage = summary.weekendGames > 0
      ? Math.round((player.weekendGames / summary.weekendGames) * 100)
      : 0;
    player.totalPercentage = summary.totalGames > 0
      ? Math.round((player.totalGames / summary.totalGames) * 100)
      : 0;

    // Calculate difference if games2024 exists
    if (player.games2024 !== null && player.games2024 !== undefined) {
      player.difference = player.totalGames - player.games2024;
    }
  });

  // Update main leaderboard
  const existingLeaderboardPlayers = new Map();
  mainLeaderboard.forEach((player) => {
    existingLeaderboardPlayers.set(player.name, player);
  });

  // Get max ID
  const maxId = mainLeaderboard.length > 0
    ? Math.max(...mainLeaderboard.map(p => p.id))
    : 0;

  // Track total own goals for logging
  let totalOwnGoals = 0;

  // Update existing players and add new ones
  leaderboardStats.forEach((stats, playerName) => {
    let player = existingLeaderboardPlayers.get(playerName);

    if (!player) {
      // New player - get position from profiles or default to ["MID"]
      const profile = playerProfiles.find(p => p.name === playerName);
      // Position is always an array
      const position = profile?.position && Array.isArray(profile.position) 
        ? profile.position 
        : ['MID'];

      player = {
        id: maxId + 1 + Array.from(leaderboardStats.keys()).indexOf(playerName),
        name: playerName,
        position: position,
        matches: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        cleanSheets: 0,
        goals: 0,
        hatTricks: 0,
        ownGoals: 0,
        weekendStats: createEmptyStats(),
        weekdayStats: createEmptyStats(),
      };
      mainLeaderboard.push(player);
      existingLeaderboardPlayers.set(playerName, player);
      console.log(`  ➕ Added new player to main leaderboard: ${playerName} (${position})`);
    }

    // Ensure the player has weekendStats and weekdayStats (for existing players)
    if (!player.weekendStats) {
      player.weekendStats = createEmptyStats();
    }
    if (!player.weekdayStats) {
      player.weekdayStats = createEmptyStats();
    }
    if (player.ownGoals === undefined) {
      player.ownGoals = 0;
    }

    // Update overall stats
    player.matches = stats.matches;
    player.wins = stats.wins;
    player.losses = stats.losses;
    player.draws = stats.draws;
    player.goals = stats.goals;
    player.hatTricks = stats.hatTricks;
    player.cleanSheets = stats.cleanSheets;
    player.ownGoals = stats.ownGoals;
    
    // Update weekend stats
    player.weekendStats = { ...stats.weekendStats };
    
    // Update weekday stats
    player.weekdayStats = { ...stats.weekdayStats };

    totalOwnGoals += stats.ownGoals;
  });

  // Calculate and update goal totals in tracker file
  let totalGoals = 0;
  let weekendGoals = 0;
  let weekdayGoals = 0;

  playedMatches.forEach((match) => {
    // Calculate totalGoals for match from attendance data
    // Own goals count as goals too (they're scored for the opposing team)
    let matchTotalGoals = 0;
    let matchOwnGoals = 0;
    const allPlayers = getAllPlayersFromAttendance(match.attendance);
    allPlayers.forEach(player => {
      matchTotalGoals += player.goals || 0;
      matchOwnGoals += player.ownGoals || 0;
    });
    
    // Total goals includes both regular goals and own goals
    const calculatedTotal = matchTotalGoals + matchOwnGoals;
    
    // Validate against scoreline if available
    if (match.scoreline && typeof match.scoreline === 'object') {
      const scorelineTotal = Object.values(match.scoreline).reduce((sum, score) => sum + (score || 0), 0);
      if (scorelineTotal !== calculatedTotal) {
        console.warn(`  ⚠️  Match ${match.date}: Scoreline total (${scorelineTotal}) doesn't match calculated goals (${calculatedTotal})`);
        console.warn(`      Regular goals: ${matchTotalGoals}, Own goals: ${matchOwnGoals}`);
      }
    }
    
    // Update match totalGoals if different
    if (match.totalGoals !== calculatedTotal) {
      match.totalGoals = calculatedTotal;
    }

    // Add to appropriate totals
    totalGoals += calculatedTotal;
    if (match.day === 'Weekend') {
      weekendGoals += calculatedTotal;
    } else if (match.day === 'Midweek') {
      weekdayGoals += calculatedTotal;
    }
  });

  // Update tracker file with goal totals
  trackerData.totalGoals = totalGoals;
  trackerData.weekendGoals = weekendGoals;
  trackerData.weekdayGoals = weekdayGoals;

  // Reorder tracker data to have goals at top
  const { season, totalGoals: tg, weekendGoals: wg, weekdayGoals: wdg, matches, allPlayers } = trackerData;
  const reorderedTracker = {
    season,
    totalGoals: tg,
    weekendGoals: wg,
    weekdayGoals: wdg,
    matches,
    allPlayers
  };

  // Write updated files
  fs.writeFileSync(trackerPath, JSON.stringify(reorderedTracker, null, 2));
  fs.writeFileSync(attendanceLeaderboardPath, JSON.stringify(attendanceLeaderboard, null, 2));
  fs.writeFileSync(mainLeaderboardPath, JSON.stringify(mainLeaderboard, null, 2));

  console.log(`✅ Recomputed local JSON stats for ${year} (not Supabase):`);
  console.log(`   - Attendance leaderboard: ${attendanceLeaderboard.players.length} players`);
  console.log(`   - Main leaderboard: ${mainLeaderboard.length} players`);
  console.log(`   - Total matches processed: ${playedMatches.length}`);
  console.log(`   - Total goals: ${totalGoals} (Weekend: ${weekendGoals}, Weekday: ${weekdayGoals})`);
  console.log(`   - Total own goals: ${totalOwnGoals}`);
} catch (error) {
  console.error('❌ Error syncing stats:', error);
  process.exit(1);
}
