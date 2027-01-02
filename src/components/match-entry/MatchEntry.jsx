import { Select } from "../ui/index.js";
import { useState, useMemo, useEffect, useCallback } from "react";
import "./MatchEntry.css";
import { config } from "../../leaderboard-config";
import { isSeasonPaused } from "../../utils/season-control.js";
import {
  getCurrentSession,
  signInWithPassword,
  signOut,
} from "../../services/supabase/auth";
import {
  fetchAvailableSeasonYears,
  fetchFirstUnfilledMatchIdForMonth,
  fetchMatchEntryById,
  fetchNextUnfilledMatchId,
  refreshSeasonStats,
  saveMatchEntry,
} from "../../services/supabase/data";
import { usePlayerProfiles } from "../../hooks/usePlayerProfiles";
import { fetchLineups, lineupsConfigured } from "../../services/supabase/lineups.js";
import { lineupToEntry } from "../../utils/lineup.js";
import { SavedLineupBanner } from "./SavedLineupBanner.jsx";

// Available team colors
const TEAM_COLORS = ["RED", "BLUE", "BLACK", "WHITE", "YELLOW"];

// Position codes for 8v8 formation
const POSITIONS = ["GK", "RB", "CB", "LB", "RM", "CM", "LM", "ST"];

const MATCH_MODES = {
  "8v8": ["GK", "LB", "CB", "RB", "LM", "CM", "RM", "ST"],
  "9v9": ["GK", "LB", "CB", "RB", "LM", "CM", "RM", "ST", "ST"],
};

const DEFAULT_MATCH_MODE = "8v8";

// Dynamically import all available attendance data files
const attendanceDataModules = import.meta.glob('../../data/attendance-data/20*.json', { eager: true });

// Build attendanceDataByYear object from imported modules
const attendanceDataByYear = {};
Object.entries(attendanceDataModules).forEach(([path, module]) => {
  const yearMatch = path.match(/(\d{4})\.json$/);
  if (yearMatch) {
    attendanceDataByYear[yearMatch[1]] = module.default;
  }
});

// Available years for dropdown (sorted descending)
const STATIC_AVAILABLE_YEARS = Object.keys(attendanceDataByYear).sort((a, b) => b - a);

// The season everything opens on (Admins Corner -> Season Control); a season that has no bundled JSON file
// (2027 onwards) is listed from the start so the Year dropdown never holds a year it does not offer.
const DEFAULT_ENTRY_YEAR = String(config.STATS_LEADERBOARD?.defaultSeason ?? "");
const INITIAL_YEARS = /^\d{4}$/.test(DEFAULT_ENTRY_YEAR) && !STATIC_AVAILABLE_YEARS.includes(DEFAULT_ENTRY_YEAR)
  ? [DEFAULT_ENTRY_YEAR, ...STATIC_AVAILABLE_YEARS].sort((a, b) => b - a)
  : STATIC_AVAILABLE_YEARS;
// Paused seasons take no new match entries.
const enterableYears = (years) => years.filter((y) => !isSeasonPaused(y));

// Create a player template; position defaults to "ST" for manually added rows
const createPlayer = (position = "ST") => ({
  name: "",
  position,
  goals: 0,
  ownGoals: 0,
  cleanSheet: false,
  groupStatus: "REGULAR",
  rotatedGoalie: false,
});

// Create player from existing data
const createPlayerFromData = (playerData) => ({
  name: playerData.name || "",
  position: playerData.position || "ST",
  goals: playerData.goals || 0,
  ownGoals: playerData.ownGoals || 0,
  cleanSheet: playerData.cleanSheet || false,
  groupStatus: playerData.groupStatus || "REGULAR",
  rotatedGoalie: !!playerData.rotatedGoalie,
});

// Returns the first match in the current year that hasn't been played or cancelled yet,
// up to and including today — this is almost always the match we need to enter next.
const findNextUnfilledMatchIdFromStatic = () => {
  const currentYear = new Date().getFullYear().toString();
  const yearData = attendanceDataByYear[currentYear];
  if (!yearData?.matches) return "";
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  const unfilled = yearData.matches.find(m => {
    if (m.matchPlayed || m.matchCancelled) return false;
    const [dd, mm, yyyy] = m.id.split("-").map(Number);
    return new Date(yyyy, mm - 1, dd) <= today;
  });
  return unfilled?.id ?? "";
};

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// Same as findNextUnfilledMatchIdFromStatic, but scoped to one calendar month of a given year
// (not just the system's current year). Still requires date <= today.
const findFirstUnfilledMatchIdInMonth = (yearStr, month) => {
  const yearData = attendanceDataByYear[yearStr];
  if (!yearData?.matches) return "";
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  const unfilled = yearData.matches.find(m => {
    if (m.matchPlayed || m.matchCancelled) return false;
    const [dd, mm, yyyy] = m.id.split("-").map(Number);
    if (mm !== month) return false;
    return new Date(yyyy, mm - 1, dd) <= today;
  });
  return unfilled?.id ?? "";
};

// Month (1-12) parsed from a DD-MM-YYYY match id, or null if it doesn't parse.
const deriveMonthFromMatchId = (id) => {
  if (!id) return null;
  const parts = id.split("-");
  if (parts.length !== 3) return null;
  const month = Number(parts[1]);
  return Number.isFinite(month) && month >= 1 && month <= 12 ? month : null;
};

// Resolves the first unfilled match id for (year, month), using Supabase for 2026+
// seasons (falling back to the static JSON on any error) and the static JSON otherwise.
const resolveDefaultMatchIdForMonth = async (yearStr, month) => {
  const yearNum = Number(yearStr);
  if (!Number.isFinite(yearNum)) return "";
  if (config.SUPABASE?.enabled && yearNum >= 2026) {
    try {
      return (await fetchFirstUnfilledMatchIdForMonth(yearNum, month)) || "";
    } catch {
      return findFirstUnfilledMatchIdInMonth(yearStr, month);
    }
  }
  return findFirstUnfilledMatchIdInMonth(yearStr, month);
};

export const MatchEntry = () => {
  const playerProfiles = usePlayerProfiles();
  // Form state
  const [availableYears, setAvailableYears] = useState(() => enterableYears(INITIAL_YEARS));
  const [year, setYear] = useState(() => (enterableYears(INITIAL_YEARS).includes(DEFAULT_ENTRY_YEAR) ? DEFAULT_ENTRY_YEAR : enterableYears(INITIAL_YEARS)[0]) || "2026");
  const [matchId, setMatchId] = useState("");
  // Month (1-12) backing the Month dropdown; null until the first default match id
  // has been resolved (see the default-fill effect below).
  const [selectedMonth, setSelectedMonth] = useState(null);
  const [matchMode, setMatchMode] = useState(DEFAULT_MATCH_MODE);
  const [team1Color, setTeam1Color] = useState("RED");
  const [team2Color, setTeam2Color] = useState("BLUE");
  const [team1Score, setTeam1Score] = useState(0);
  const [team2Score, setTeam2Score] = useState(0);
  const [isFullHouse, setIsFullHouse] = useState(false);
  const [isCancelled, setIsCancelled] = useState(false);
  const [isTournament, setIsTournament] = useState(false);
  const [team1RotatingGoalie, setTeam1RotatingGoalie] = useState(false);
  const [team2RotatingGoalie, setTeam2RotatingGoalie] = useState(false);
  const [team1Players, setTeam1Players] = useState(() => MATCH_MODES[DEFAULT_MATCH_MODE].map(pos => createPlayer(pos)));
  const [team2Players, setTeam2Players] = useState(() => MATCH_MODES[DEFAULT_MATCH_MODE].map(pos => createPlayer(pos)));
  
  // Others goals (unattributed goals for each team)
  const [team1OthersGoals, setTeam1OthersGoals] = useState(0);
  const [team2OthersGoals, setTeam2OthersGoals] = useState(0);

  // Freeform match-level note (6v6, a last-minute untracked fill-in, who stood out, etc.)
  const [matchNotes, setMatchNotes] = useState("");
  
  // Output state
  const [generatedJson, setGeneratedJson] = useState("");
  const [copySuccess, setCopySuccess] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [error, setError] = useState("");
  const [loadedFromData, setLoadedFromData] = useState(false);
  // The lineup members saved for this match, if any ({ payload, editorName, updatedAt }).
  const [savedLineup, setSavedLineup] = useState(null);
  const [session, setSession] = useState(null);
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  // Get all known player names
  const allKnownPlayers = useMemo(() => {
    return playerProfiles.map(p => p.name).sort();
  }, [playerProfiles]);

  useEffect(() => {
    if (!config.SUPABASE?.enabled || !config.SUPABASE?.requireAuthForMatchEntry) return;
    getCurrentSession()
      .then(setSession)
      .catch(() => {
        setSession(null);
      });
  }, []);

  useEffect(() => {
    if (!config.SUPABASE?.enabled) return;
    fetchAvailableSeasonYears()
      .then((dbYears) => {
        const merged = enterableYears(Array.from(new Set([...dbYears, ...INITIAL_YEARS])))
          .sort((a, b) => Number(b) - Number(a));
        setAvailableYears(merged);
        if (!merged.includes(year)) {
          setYear(merged[0] || "2026");
        }
      })
      .catch(() => {
        setAvailableYears(enterableYears(INITIAL_YEARS));
      });
  }, [year]);

  // Resolves the initial default match id and, from it, the Month dropdown's default.
  // Only runs before selectedMonth is known: once a month exists (whether derived here
  // or picked by the admin), Year/Month changes are handled explicitly by
  // handleYearChange/handleMonthChange instead, so an empty result there isn't
  // silently overwritten by this "today's default" logic.
  useEffect(() => {
    if (matchId) return;
    if (selectedMonth != null) return;
    const selectedYearNum = Number(year);
    if (!Number.isFinite(selectedYearNum)) return;

    const applyDefault = (id) => {
      setMatchId(id || "");
      setSelectedMonth(deriveMonthFromMatchId(id) ?? new Date().getMonth() + 1);
    };

    if (!(config.SUPABASE?.enabled && selectedYearNum >= 2026)) {
      applyDefault(findNextUnfilledMatchIdFromStatic());
      return;
    }

    fetchNextUnfilledMatchId(selectedYearNum)
      .then(applyDefault)
      .catch(() => {
        applyDefault(findNextUnfilledMatchIdFromStatic());
      });
  }, [year, matchId, selectedMonth]);

  // Explicit handlers for the Year/Month dropdowns: once a month is known, both
  // controls always re-resolve "first unfilled match" for the current (year, month)
  // pair together, so they never drift out of sync with each other.
  const handleMonthChange = (month) => {
    setSelectedMonth(month);
    resolveDefaultMatchIdForMonth(year, month).then((id) => setMatchId(id));
  };

  const handleYearChange = (newYear) => {
    setYear(newYear);
    if (selectedMonth != null) {
      resolveDefaultMatchIdForMonth(newYear, selectedMonth).then((id) => setMatchId(id));
    }
  };

  // Get players already entered in both teams (for filtering autocomplete)
  const usedPlayerNames = useMemo(() => {
    const names = new Set();
    team1Players.forEach(p => {
      if (p.name.trim()) names.add(p.name.trim().toLowerCase());
    });
    team2Players.forEach(p => {
      if (p.name.trim()) names.add(p.name.trim().toLowerCase());
    });
    return names;
  }, [team1Players, team2Players]);

  // Get available player names for autocomplete (excluding already used)
  const getAvailablePlayersForInput = useCallback((currentPlayerName) => {
    return allKnownPlayers.filter(name => {
      // Always include the current player's name (so they can see it selected)
      if (currentPlayerName && name.toLowerCase() === currentPlayerName.trim().toLowerCase()) {
        return true;
      }
      // Exclude already used names
      return !usedPlayerNames.has(name.toLowerCase());
    });
  }, [allKnownPlayers, usedPlayerNames]);

  // Get available positions for a player on a team.
  // When rotating goalie is true for the team, GK is excluded (no single GK).
  // Multiple players can share the same position (duplicates allowed).
  const getAvailablePositions = useCallback((teamPlayers, playerIndex, isRotatingGoalie) => {
    const currentPosition = teamPlayers[playerIndex]?.position;
    if (isRotatingGoalie) {
      return POSITIONS.filter(pos => pos !== "GK" || pos === currentPosition);
    }
    return [...POSITIONS];
  }, []);

  // Parse year from match ID (format: DD-MM-YYYY)
  const parseYearFromMatchId = useCallback((id) => {
    if (!id) return null;
    const parts = id.trim().split("-");
    if (parts.length === 3 && parts[2].length === 4) {
      const yearStr = parts[2];
      if (availableYears.includes(yearStr)) {
        return yearStr;
      }
    }
    return null;
  }, [availableYears]);

  // Find match data by ID
  const findMatchById = useCallback((id, yearToSearch) => {
    if (!id || !yearToSearch) return null;
    const yearData = attendanceDataByYear[yearToSearch];
    if (!yearData?.matches) return null;
    return yearData.matches.find(m => m.id === id.trim()) || null;
  }, []);

  // Populate form from existing match data
  const populateFromMatchData = useCallback((matchData) => {
    if (!matchData) return;

    setIsCancelled(!!matchData.matchCancelled);
    setIsFullHouse(matchData.isFullHouse || false);
    setIsTournament(!!matchData.isTournament);
    setTeam1RotatingGoalie(!!matchData.team1RotatingGoalie);
    setTeam2RotatingGoalie(!!matchData.team2RotatingGoalie);
    setMatchNotes(matchData.matchNotes || "");

    // Get team colors from attendance
    const teamColors = Object.keys(matchData.attendance || {});
    if (teamColors.length >= 2) {
      const color1 = teamColors[0];
      const color2 = teamColors[1];
      setTeam1Color(color1);
      setTeam2Color(color2);

      // Get scoreline values for attribution calculation
      const score1 = matchData.scoreline?.[color1] || 0;
      const score2 = matchData.scoreline?.[color2] || 0;

      // Process team 1 players
      const team1Data = matchData.attendance[color1] || [];
      let team1OthersCount = 0;
      let team1PlayerGoals = 0;
      const team1PlayersList = [];
      
      team1Data.forEach(p => {
        if (p.name === "Others") {
          team1OthersCount += p.goals || 0;
        } else {
          team1PlayersList.push(createPlayerFromData(p));
          team1PlayerGoals += p.goals || 0;
        }
      });

      // Process team 2 players
      const team2Data = matchData.attendance[color2] || [];
      let team2OthersCount = 0;
      let team2PlayerGoals = 0;
      const team2PlayersList = [];
      
      team2Data.forEach(p => {
        if (p.name === "Others") {
          team2OthersCount += p.goals || 0;
        } else {
          team2PlayersList.push(createPlayerFromData(p));
          team2PlayerGoals += p.goals || 0;
        }
      });

      // Calculate own goals: team1's own goals count for team2, team2's own goals count for team1
      let team1OwnGoals = 0; // Own goals from team1 (RED) that count for team2 (BLUE)
      let team2OwnGoals = 0; // Own goals from team2 (BLUE) that count for team1 (RED)
      
      team1Data.forEach(p => {
        team1OwnGoals += p.ownGoals || 0; // RED's own goals count for BLUE
      });
      
      team2Data.forEach(p => {
        team2OwnGoals += p.ownGoals || 0; // BLUE's own goals count for RED
      });

      // Calculate unattributed goals if player goals + others + opponent OG don't match scoreline
      // Team score = team's goals + opponent's own goals
      const expectedTeam1Goals = score1 - team2OwnGoals;
      const expectedTeam2Goals = score2 - team1OwnGoals;
      
      const team1Attributed = team1PlayerGoals + team1OthersCount;
      const team2Attributed = team2PlayerGoals + team2OthersCount;
      
      // If there's a gap, add to Others
      if (expectedTeam1Goals > team1Attributed) {
        team1OthersCount += (expectedTeam1Goals - team1Attributed);
      }
      if (expectedTeam2Goals > team2Attributed) {
        team2OthersCount += (expectedTeam2Goals - team2Attributed);
      }

      const detectModeFromTeamSize = (players) => {
        const validPlayers = players.filter((p) => p.name.trim() && p.name !== "Others");
        return validPlayers.length >= 9 ? "9v9" : "8v8";
      };
      const detectedMode =
        detectModeFromTeamSize(team1PlayersList) === "9v9" ||
        detectModeFromTeamSize(team2PlayersList) === "9v9"
          ? "9v9"
          : "8v8";
      setMatchMode(detectedMode);
      
      setTeam1Players(team1PlayersList.length > 0 ? team1PlayersList : [createPlayer()]);
      setTeam1OthersGoals(team1OthersCount);
      setTeam2Players(team2PlayersList.length > 0 ? team2PlayersList : [createPlayer()]);
      setTeam2OthersGoals(team2OthersCount);

      // Set scoreline
      setTeam1Score(score1);
      setTeam2Score(score2);
    }

    setLoadedFromData(true);
    setError("");
  }, []);

  // Auto-detect year and load match data when match ID changes
  useEffect(() => {
    let cancelled = false;

    const loadMatch = async () => {
      if (!matchId) {
        setLoadedFromData(false);
        return;
      }

      // Parse year from match ID
      const detectedYear = parseYearFromMatchId(matchId);
      if (detectedYear && detectedYear !== year) {
        setYear(detectedYear);
      }

      const yearToSearch = detectedYear || year;
      let existingMatch = null;

      // Prefer Supabase for prefill so edits round-trip correctly.
      if (config.SUPABASE?.enabled) {
        try {
          existingMatch = await fetchMatchEntryById({
            matchId,
            seasonYear: Number(yearToSearch),
          });
        } catch {
          existingMatch = null;
        }
      }

      // Fallback to bundled JSON for local/offline compatibility.
      if (!existingMatch) {
        existingMatch = findMatchById(matchId, yearToSearch);
      }

      if (cancelled) return;

      if (existingMatch && (existingMatch.matchPlayed || existingMatch.matchCancelled)) {
        populateFromMatchData(existingMatch);
      } else {
        setLoadedFromData(false);
      }
    };

    loadMatch();

    return () => {
      cancelled = true;
    };
  }, [matchId, year, parseYearFromMatchId, findMatchById, populateFromMatchData]);

  // Look for a saved lineup once the Match ID is complete (DD-MM-YYYY), not on every keystroke.
  useEffect(() => {
    setSavedLineup(null);
    const id = matchId.trim();
    if (!lineupsConfigured || !/^\d{2}-\d{2}-\d{4}$/.test(id)) return undefined;
    let cancelled = false;
    fetchLineups([id])
      .then(([lineup]) => {
        if (!cancelled) setSavedLineup(lineup ?? null);
      })
      .catch(() => {}); // no lineup tables yet: nothing to offer
    return () => {
      cancelled = true;
    };
  }, [matchId]);

  // Fills in teams, colours and positions from the saved lineup. Scores and goals are reset: the
  // lineup is a plan, the admin enters what happened.
  const applySavedLineup = () => {
    const entry = lineupToEntry(savedLineup?.payload);
    if (!entry) return;
    if (entry.team1Color === entry.team2Color) {
      setError("The saved lineup has both teams in the same colour. Fix it in Create Lineup first.");
      return;
    }
    const hasNames = [...team1Players, ...team2Players].some((p) => p.name.trim());
    if (hasNames && !window.confirm("Replace the players already entered with the saved lineup?")) return;
    const rows = (list) => (list.length > 0 ? list.map((p) => ({ ...createPlayer(p.position), name: p.name })) : [createPlayer()]);
    setMatchMode(entry.matchMode);
    setTeam1Color(entry.team1Color);
    setTeam2Color(entry.team2Color);
    setTeam1Players(rows(entry.team1));
    setTeam2Players(rows(entry.team2));
    setTeam1Score(0);
    setTeam2Score(0);
    setTeam1OthersGoals(0);
    setTeam2OthersGoals(0);
    setLoadedFromData(false);
    setError("");
  };

  // Update clean sheets when scores change
  useEffect(() => {
    // Auto-calculate clean sheet for GK based on opposition score
    setTeam1Players(prev => prev.map(p => ({
      ...p,
      cleanSheet: p.position === "GK" ? team2Score === 0 : p.cleanSheet,
    })));
    setTeam2Players(prev => prev.map(p => ({
      ...p,
      cleanSheet: p.position === "GK" ? team1Score === 0 : p.cleanSheet,
    })));
  }, [team1Score, team2Score]);

  // Auto-calculate "Others" goals when scoreline or player goals change (only if not loaded from data)
  useEffect(() => {
    if (loadedFromData) return; // Don't auto-calculate if data was loaded from existing match
    
    const team1PlayerGoals = team1Players.reduce((sum, p) => sum + (p.goals || 0), 0);
    const team2PlayerGoals = team2Players.reduce((sum, p) => sum + (p.goals || 0), 0);
    const team1OwnGoals = team1Players.reduce((sum, p) => sum + (p.ownGoals || 0), 0);
    const team2OwnGoals = team2Players.reduce((sum, p) => sum + (p.ownGoals || 0), 0);
    
    // Team score = team's player goals + opponent's own goals
    // So: team's expected player goals = team score - opponent's own goals
    const expectedTeam1PlayerGoals = team1Score - team2OwnGoals;
    const expectedTeam2PlayerGoals = team2Score - team1OwnGoals;
    
    // Calculate unattributed goals (difference between expected and actual player goals)
    const team1Unattributed = Math.max(0, expectedTeam1PlayerGoals - team1PlayerGoals);
    const team2Unattributed = Math.max(0, expectedTeam2PlayerGoals - team2PlayerGoals);
    
    // Only update if there's a change to avoid infinite loops
    setTeam1OthersGoals(prev => prev !== team1Unattributed ? team1Unattributed : prev);
    setTeam2OthersGoals(prev => prev !== team2Unattributed ? team2Unattributed : prev);
  }, [team1Score, team2Score, team1Players, team2Players, loadedFromData]);

  // Add player to team
  const addPlayer = (team) => {
    if (team === 1) {
      setTeam1Players([...team1Players, createPlayer()]);
    } else {
      setTeam2Players([...team2Players, createPlayer()]);
    }
  };

  // Remove player from team
  const removePlayer = (team, index) => {
    if (team === 1) {
      setTeam1Players(team1Players.filter((_, i) => i !== index));
    } else {
      setTeam2Players(team2Players.filter((_, i) => i !== index));
    }
  };

  // Update player field
  const updatePlayer = (team, index, field, value) => {
    const players = team === 1 ? [...team1Players] : [...team2Players];
    players[index] = { ...players[index], [field]: value };
    
    // Auto-update clean sheet for GK
    if (field === "position" || field === "cleanSheet") {
      const oppositionScore = team === 1 ? team2Score : team1Score;
      if (players[index].position === "GK") {
        players[index].cleanSheet = oppositionScore === 0;
      }
    }
    
    // Auto-lookup group status from player profiles
    if (field === "name") {
      const profile = playerProfiles.find(p => p.name.toLowerCase() === value.toLowerCase());
      if (profile?.groupAvailibility === "ONLOAN") {
        players[index].groupStatus = "ONLOAN";
      } else {
        players[index].groupStatus = "REGULAR";
      }
    }
    
    if (team === 1) {
      setTeam1Players(players);
    } else {
      setTeam2Players(players);
    }
  };

  // Calculate totals (including Others goals)
  const team1GoalsTotal = team1Players.reduce((sum, p) => sum + (p.goals || 0), 0) + team1OthersGoals;
  const team2GoalsTotal = team2Players.reduce((sum, p) => sum + (p.goals || 0), 0) + team2OthersGoals;
  const team1OwnGoals = team1Players.reduce((sum, p) => sum + (p.ownGoals || 0), 0);
  const team2OwnGoals = team2Players.reduce((sum, p) => sum + (p.ownGoals || 0), 0);
  
  // Team score = team's goals + opposition's own goals
  const calculatedTeam1Score = team1GoalsTotal + team2OwnGoals;
  const calculatedTeam2Score = team2GoalsTotal + team1OwnGoals;

  // Determine if this is a historical backfill
  const isBackfill = parseInt(year) < 2026;

  // Generate match JSON
  const generateMatchJson = () => {
    if (!matchId.trim()) {
      setError("Match ID is required (e.g., 04-01-2025)");
      return null;
    }
    
    const team1NamedPlayers = team1Players.filter((p) => p.name.trim()).length;
    const team2NamedPlayers = team2Players.filter((p) => p.name.trim()).length;
    const hasAnyNamedPlayers = team1NamedPlayers > 0 || team2NamedPlayers > 0;

    if (!isCancelled && !isTournament && (team1NamedPlayers === 0 || team2NamedPlayers === 0)) {
      setError("Each team must have at least one player");
      return null;
    }

    // Determine day type from date
    const dateParts = matchId.split("-");
    if (dateParts.length !== 3) {
      setError("Invalid match ID format. Use DD-MM-YYYY");
      return null;
    }
    
    const dateStr = `${dateParts[0]}/${dateParts[1]}/${dateParts[2]}`;
    const date = new Date(`${dateParts[2]}-${dateParts[1]}-${dateParts[0]}`);
    const dayOfWeek = date.getDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
    
    setError("");

    // Build team 1 players array (including Others if there are unattributed goals)
    const team1Attendance = team1Players
      .filter(p => p.name.trim())
      .map(p => ({
        name: p.name.trim(),
        goals: p.goals || 0,
        ownGoals: p.ownGoals || 0,
        cleanSheet: p.cleanSheet || false,
        groupStatus: p.groupStatus,
        position: p.position,
        ...(p.rotatedGoalie && { rotatedGoalie: true }),
      }));
    
    // Add "Others" entry if there are unattributed goals
    if (team1OthersGoals > 0) {
      team1Attendance.push({
        name: "Others",
        goals: team1OthersGoals,
        ownGoals: 0,
        cleanSheet: false,
        groupStatus: "REGULAR",
        position: "ST",
      });
    }

    // Build team 2 players array (including Others if there are unattributed goals)
    const team2Attendance = team2Players
      .filter(p => p.name.trim())
      .map(p => ({
        name: p.name.trim(),
        goals: p.goals || 0,
        ownGoals: p.ownGoals || 0,
        cleanSheet: p.cleanSheet || false,
        groupStatus: p.groupStatus,
        position: p.position,
        ...(p.rotatedGoalie && { rotatedGoalie: true }),
      }));
    
    // Add "Others" entry if there are unattributed goals
    if (team2OthersGoals > 0) {
      team2Attendance.push({
        name: "Others",
        goals: team2OthersGoals,
        ownGoals: 0,
        cleanSheet: false,
        groupStatus: "REGULAR",
        position: "ST",
      });
    }

    const matchData = {
      id: matchId.trim(),
      date: dateStr,
      day: isWeekend ? "Weekend" : "Midweek",
      matchPlayed: !isCancelled,
      matchCancelled: !!isCancelled,
      isTournament: !!isTournament,
      isFullHouse: isCancelled ? false : isFullHouse,
      ...(isBackfill && { isBackfilled: true }),
      ...(team1RotatingGoalie && !isCancelled && { team1RotatingGoalie: true }),
      ...(team2RotatingGoalie && !isCancelled && { team2RotatingGoalie: true }),
      ...(matchNotes.trim() && { matchNotes: matchNotes.trim() }),
      attendance: isCancelled || (isTournament && !hasAnyNamedPlayers)
        ? {}
        : {
            [team1Color]: team1Attendance,
            [team2Color]: team2Attendance,
          },
      scoreline: isCancelled || (isTournament && !hasAnyNamedPlayers)
        ? {}
        : {
            [team1Color]: team1Score,
            [team2Color]: team2Score,
          },
      totalGoals: isCancelled || (isTournament && !hasAnyNamedPlayers) ? 0 : team1Score + team2Score,
    };

    return { year, matchData };
  };

  // Generate and display JSON
  const handleGenerate = () => {
    const result = generateMatchJson();
    if (result) {
      const output = {
        year: result.year,
        matchId: result.matchData.id,
        matchData: result.matchData,
      };
      setGeneratedJson(JSON.stringify(output, null, 2));
      setCopySuccess(false);
      setSavedSuccess(false);
    }
  };

  // Copy to clipboard
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(generatedJson);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    } catch {
      setError("Failed to copy to clipboard");
    }
  };

  // Save via Supabase or local API fallback
  const handleSave = async () => {
    const result = generateMatchJson();
    if (!result) return;

    try {
      if (config.SUPABASE?.enabled && config.SUPABASE?.writeEnabled) {
        if (requiresSignIn && !session) {
          setError("Please sign in to save match data.");
          return;
        }
        await saveMatchEntry({ year: result.year, matchData: result.matchData });
        await refreshSeasonStats(result.year);
        setSavedLineup(null); // the database drops the lineup once the match is saved
        setSavedSuccess(true);
        setError("");
        setTimeout(() => setSavedSuccess(false), 3000);
        return;
      }

      const response = await fetch("http://localhost:3001/api/save-match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year: result.year, matchData: result.matchData }),
      });
      if (!response.ok) {
        const data = await response.json();
        setError(data.error || "Failed to save match");
        return;
      }
      setSavedSuccess(true);
      setError("");
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (e) {
      setError(
        e?.message ||
          "Could not save match. If using local mode, run: node scripts/save-match-server.js"
      );
    }
  };

  const handleSignIn = async () => {
    setAuthLoading(true);
    setError("");
    try {
      const data = await signInWithPassword({ email: authEmail.trim(), password: authPassword });
      setSession(data.session || null);
      setAuthPassword("");
    } catch (e) {
      setError(e?.message || "Failed to sign in");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut();
      setSession(null);
    } catch (e) {
      setError(e?.message || "Failed to sign out");
    }
  };

  const requiresSignIn =
    config.SUPABASE?.enabled &&
    config.SUPABASE?.writeEnabled &&
    config.SUPABASE?.requireAuthForMatchEntry;
  const usingSupabaseWrite = config.SUPABASE?.enabled && config.SUPABASE?.writeEnabled;

  // Clear form
  const handleClear = () => {
    setMatchMode(DEFAULT_MATCH_MODE);
    const resetYear = availableYears[0] || "2026";
    setYear(resetYear);
    setMatchId("");
    setSelectedMonth(null);
    setTeam1Color("RED");
    setTeam2Color("BLUE");
    setTeam1Score(0);
    setTeam2Score(0);
    setIsFullHouse(false);
    setIsCancelled(false);
    setIsTournament(false);
    setTeam1RotatingGoalie(false);
    setTeam2RotatingGoalie(false);
    setTeam1Players(MATCH_MODES[DEFAULT_MATCH_MODE].map(pos => createPlayer(pos)));
    setTeam2Players(MATCH_MODES[DEFAULT_MATCH_MODE].map(pos => createPlayer(pos)));
    setMatchNotes("");
    setTeam1OthersGoals(0);
    setTeam2OthersGoals(0);
    setGeneratedJson("");
    setError("");
    setLoadedFromData(false);
  };

  return (
    <div className="match-entry">
      <div className="match-entry-header">
        <h2>📝 Match Data Entry</h2>
        <p className="subtitle">
          Enter match data in one go.{" "}
          {isBackfill && <span className="backfill-badge">📋 Backfill Mode</span>}
          {loadedFromData && <span className="loaded-badge">✓ Data Loaded</span>}
        </p>
      </div>

      {error && <div className="error-message">{error}</div>}
      
      {loadedFromData && (
        <div className="info-message">
          ℹ️ Existing match data loaded. Modify as needed and save to update.
        </div>
      )}

      {savedLineup && !loadedFromData && !isCancelled && <SavedLineupBanner lineup={savedLineup} onApply={applySavedLineup} />}

      {requiresSignIn && (
        <div className="info-message">
          {session ? (
            <>
              <span>Signed in as {session.user?.email}</span>{" "}
              <button className="btn btn-secondary" onClick={handleSignOut}>
                Sign out
              </button>
            </>
          ) : (
            <div className="form-row basic-info">
              <div className="form-group">
                <label>Email</label>
                <input
                  type="email"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="admin@example.com"
                />
              </div>
              <div className="form-group">
                <label>Password</label>
                <input
                  type="password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
              <div className="form-group">
                <label>&nbsp;</label>
                <button className="btn btn-primary" onClick={handleSignIn} disabled={authLoading}>
                  {authLoading ? "Signing in..." : "Sign in"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="form-section">
        {/* Basic Info Row */}
        <div className="form-row basic-info">
          <div className="form-group">
            <label>Year</label>
            <Select value={year} onChange={(e) => handleYearChange(e.target.value)}>
              {availableYears.map(yr => (
                <option key={yr} value={yr}>
                  {yr}{parseInt(yr) < 2026 ? " (Backfill)" : ""}
                </option>
              ))}
            </Select>
          </div>

          <div className="form-group">
            <label>Month</label>
            <Select
              value={selectedMonth ?? ""}
              onChange={(e) => handleMonthChange(Number(e.target.value))}
              title="Jumps Match ID to the first unfilled match day in this month."
            >
              {MONTH_NAMES.map((label, idx) => (
                <option key={label} value={idx + 1}>{label}</option>
              ))}
            </Select>
          </div>

          <div className="form-group">
            <label>Match ID</label>
            <input
              type="text"
              placeholder="DD-MM-YYYY"
              value={matchId}
              onChange={(e) => setMatchId(e.target.value)}
            />
          </div>

          <div className="form-group checkbox-group">
            <label>
              <input
                type="checkbox"
                checked={isFullHouse}
                onChange={(e) => setIsFullHouse(e.target.checked)}
                disabled={isCancelled}
              />
              Full House 🏠
            </label>
          </div>
          <div className="form-group checkbox-group">
            <label>
              <input
                type="checkbox"
                checked={isTournament}
                onChange={(e) => setIsTournament(e.target.checked)}
                disabled={isCancelled}
              />
              Tournament 🏆
            </label>
          </div>
          <div className="form-group checkbox-group">
            <label>
              <input
                type="checkbox"
                checked={isCancelled}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setIsCancelled(checked);
                  if (checked) {
                    setIsFullHouse(false);
                    setTeam1Score(0);
                    setTeam2Score(0);
                  }
                }}
              />
              Match Cancelled 🚫
            </label>
          </div>
          <div className="form-group">
            <label>Match Mode</label>
            <Select
              value={matchMode}
              disabled={isCancelled}
              onChange={(e) => {
                const selectedMode = e.target.value;
                setMatchMode(selectedMode);
                const template = MATCH_MODES[selectedMode] || MATCH_MODES[DEFAULT_MATCH_MODE];
                setTeam1Players(template.map((pos) => createPlayer(pos)));
                setTeam2Players(template.map((pos) => createPlayer(pos)));
                setLoadedFromData(false);
              }}
            >
              <option value="8v8">8v8</option>
              <option value="9v9">9v9 (2 ST)</option>
            </Select>
          </div>
        </div>

        {/* Team Colors & Scores */}
        <div className="scoreline-section">
          <div className="team-score-input">
            <Select 
              value={team1Color} 
              onChange={(e) => setTeam1Color(e.target.value)}
              className={`color-select color-${team1Color.toLowerCase()}`}
            >
              {TEAM_COLORS.filter(c => c !== team2Color).map(color => (
                <option key={color} value={color}>{color}</option>
              ))}
            </Select>
            <input
              type="number"
              min="0"
              value={team1Score}
              disabled={isCancelled}
              onChange={(e) => setTeam1Score(parseInt(e.target.value) || 0)}
              className="score-input"
            />
          </div>
          
          <span className="vs-divider">VS</span>
          
          <div className="team-score-input">
            <input
              type="number"
              min="0"
              value={team2Score}
              disabled={isCancelled}
              onChange={(e) => setTeam2Score(parseInt(e.target.value) || 0)}
              className="score-input"
            />
            <Select 
              value={team2Color} 
              onChange={(e) => setTeam2Color(e.target.value)}
              className={`color-select color-${team2Color.toLowerCase()}`}
            >
              {TEAM_COLORS.filter(c => c !== team1Color).map(color => (
                <option key={color} value={color}>{color}</option>
              ))}
            </Select>
          </div>
        </div>

        {/* Score Validation */}
        {!isCancelled && (calculatedTeam1Score !== team1Score || calculatedTeam2Score !== team2Score) && (
          <div className="score-warning">
            ⚠️ Player goals ({calculatedTeam1Score} - {calculatedTeam2Score}) don't match scoreline ({team1Score} - {team2Score})
          </div>
        )}

        {/* Team Players */}
        <div className="teams-container">
          {/* Team 1 */}
          <div className={`team-section team-${team1Color.toLowerCase()} ${team1RotatingGoalie ? "rotating-goalie" : ""}`}>
            <div className="team-section-header">
              <h3>{team1Color} Team</h3>
              <label className="rotating-goalie-checkbox">
                <input
                  type="checkbox"
                  checked={team1RotatingGoalie}
                  onChange={(e) => setTeam1RotatingGoalie(e.target.checked)}
                />
                Rotating GK
              </label>
            </div>
            <div className="players-table">
              <div className="players-header">
                <span className="col-name">Player</span>
                <span className="col-pos">Pos</span>
                <span className="col-goals">Goals</span>
                <span className="col-og">OG</span>
                <span className="col-cs">CS</span>
                {team1RotatingGoalie && <span className="col-rot-gk" title="Rotated as goalkeeper">Rot. GK</span>}
                <span className="col-status">Status</span>
                <span className="col-actions"></span>
              </div>
              {team1Players.map((player, idx) => (
                <div key={idx} className="match-player-row">
                  <input
                    type="text"
                    className="col-name"
                    placeholder="Player name"
                    value={player.name}
                    onChange={(e) => updatePlayer(1, idx, "name", e.target.value)}
                    list={`team1-players-${idx}`}
                  />
                  <datalist id={`team1-players-${idx}`}>
                    {getAvailablePlayersForInput(player.name).map(name => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                  <Select
                    size="sm"
                    className="col-pos"
                    value={player.position}
                    onChange={(e) => updatePlayer(1, idx, "position", e.target.value)}
                  >
                    {getAvailablePositions(team1Players, idx, team1RotatingGoalie).map(pos => (
                      <option key={pos} value={pos}>{pos}</option>
                    ))}
                  </Select>
                  <input
                    type="number"
                    className="col-goals"
                    min="0"
                    value={player.goals}
                    onChange={(e) => updatePlayer(1, idx, "goals", parseInt(e.target.value) || 0)}
                  />
                  <input
                    type="number"
                    className="col-og"
                    min="0"
                    value={player.ownGoals}
                    onChange={(e) => updatePlayer(1, idx, "ownGoals", parseInt(e.target.value) || 0)}
                  />
                  <input
                    type="checkbox"
                    className="col-cs"
                    checked={player.cleanSheet}
                    onChange={(e) => updatePlayer(1, idx, "cleanSheet", e.target.checked)}
                    disabled={player.position === "GK"}
                  />
                  {team1RotatingGoalie && (
                    <label className="col-rot-gk checkbox-cell" title="Rotated as goalkeeper">
                      <input
                        type="checkbox"
                        checked={!!player.rotatedGoalie}
                        onChange={(e) => updatePlayer(1, idx, "rotatedGoalie", e.target.checked)}
                      />
                    </label>
                  )}
                  <Select
                    size="sm"
                    className="col-status"
                    value={player.groupStatus}
                    onChange={(e) => updatePlayer(1, idx, "groupStatus", e.target.value)}
                  >
                    <option value="REGULAR">Regular</option>
                    <option value="ONLOAN">On Loan</option>
                  </Select>
                  <button
                    className="remove-btn"
                    onClick={() => removePlayer(1, idx)}
                    disabled={team1Players.length === 1}
                  >
                    ✕
                  </button>
                </div>
              ))}
              <button className="add-player-btn" onClick={() => addPlayer(1)}>
                + Add Player
              </button>
              
              {/* Others/Unattributed Goals */}
              <div className="others-goals-row">
                <label>Unattributed Goals ("Others")</label>
                <input
                  type="number"
                  min="0"
                  value={team1OthersGoals}
                  onChange={(e) => setTeam1OthersGoals(parseInt(e.target.value) || 0)}
                  placeholder="0"
                />
                <span className="others-hint">Goals with unknown scorer</span>
              </div>
            </div>
          </div>

          {/* Team 2 */}
          <div className={`team-section team-${team2Color.toLowerCase()} ${team2RotatingGoalie ? "rotating-goalie" : ""}`}>
            <div className="team-section-header">
              <h3>{team2Color} Team</h3>
              <label className="rotating-goalie-checkbox">
                <input
                  type="checkbox"
                  checked={team2RotatingGoalie}
                  onChange={(e) => setTeam2RotatingGoalie(e.target.checked)}
                />
                Rotating GK
              </label>
            </div>
            <div className="players-table">
              <div className="players-header">
                <span className="col-name">Player</span>
                <span className="col-pos">Pos</span>
                <span className="col-goals">Goals</span>
                <span className="col-og">OG</span>
                <span className="col-cs">CS</span>
                {team2RotatingGoalie && <span className="col-rot-gk" title="Rotated as goalkeeper">Rot. GK</span>}
                <span className="col-status">Status</span>
                <span className="col-actions"></span>
              </div>
              {team2Players.map((player, idx) => (
                <div key={idx} className="match-player-row">
                  <input
                    type="text"
                    className="col-name"
                    placeholder="Player name"
                    value={player.name}
                    onChange={(e) => updatePlayer(2, idx, "name", e.target.value)}
                    list={`team2-players-${idx}`}
                  />
                  <datalist id={`team2-players-${idx}`}>
                    {getAvailablePlayersForInput(player.name).map(name => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                  <Select
                    size="sm"
                    className="col-pos"
                    value={player.position}
                    onChange={(e) => updatePlayer(2, idx, "position", e.target.value)}
                  >
                    {getAvailablePositions(team2Players, idx, team2RotatingGoalie).map(pos => (
                      <option key={pos} value={pos}>{pos}</option>
                    ))}
                  </Select>
                  <input
                    type="number"
                    className="col-goals"
                    min="0"
                    value={player.goals}
                    onChange={(e) => updatePlayer(2, idx, "goals", parseInt(e.target.value) || 0)}
                  />
                  <input
                    type="number"
                    className="col-og"
                    min="0"
                    value={player.ownGoals}
                    onChange={(e) => updatePlayer(2, idx, "ownGoals", parseInt(e.target.value) || 0)}
                  />
                  <input
                    type="checkbox"
                    className="col-cs"
                    checked={player.cleanSheet}
                    onChange={(e) => updatePlayer(2, idx, "cleanSheet", e.target.checked)}
                    disabled={player.position === "GK"}
                  />
                  {team2RotatingGoalie && (
                    <label className="col-rot-gk checkbox-cell" title="Rotated as goalkeeper">
                      <input
                        type="checkbox"
                        checked={!!player.rotatedGoalie}
                        onChange={(e) => updatePlayer(2, idx, "rotatedGoalie", e.target.checked)}
                      />
                    </label>
                  )}
                  <Select
                    size="sm"
                    className="col-status"
                    value={player.groupStatus}
                    onChange={(e) => updatePlayer(2, idx, "groupStatus", e.target.value)}
                  >
                    <option value="REGULAR">Regular</option>
                    <option value="ONLOAN">On Loan</option>
                  </Select>
                  <button
                    className="remove-btn"
                    onClick={() => removePlayer(2, idx)}
                    disabled={team2Players.length === 1}
                  >
                    ✕
                  </button>
                </div>
              ))}
              <button className="add-player-btn" onClick={() => addPlayer(2)}>
                + Add Player
              </button>
              
              {/* Others/Unattributed Goals */}
              <div className="others-goals-row">
                <label>Unattributed Goals ("Others")</label>
                <input
                  type="number"
                  min="0"
                  value={team2OthersGoals}
                  onChange={(e) => setTeam2OthersGoals(parseInt(e.target.value) || 0)}
                  placeholder="0"
                />
                <span className="others-hint">Goals with unknown scorer</span>
              </div>
            </div>
          </div>
        </div>

        {/* Note: Datalists for player autocomplete are now per-player for intelligent filtering */}

        {/* Match Notes */}
        <div className="match-notes-section">
          <label htmlFor="match-notes-textarea">
            Match Notes <span className="match-notes-optional">(optional)</span>
          </label>
          <textarea
            id="match-notes-textarea"
            className="match-notes-textarea"
            rows={4}
            value={matchNotes}
            onChange={(e) => setMatchNotes(e.target.value)}
            placeholder="Anything worth remembering — e.g. it was a 6v6, a last-minute fill-in helped out and wasn't charged, who had a blinder..."
          />
          <span className="match-notes-hint">
            Shown on the Weekly Tracker match view and included in the attendance CSV export.
          </span>
        </div>

        {/* Action Buttons */}
        <div className="action-buttons">
          <button className="btn btn-primary" onClick={handleGenerate}>
            📋 Generate JSON
          </button>
          <button
            className="btn btn-success"
            onClick={handleSave}
            disabled={requiresSignIn && !session}
          >
            💾 Save Match
          </button>
          <button className="btn btn-secondary" onClick={handleClear}>
            🔄 Clear Form
          </button>
        </div>

        {/* Success Message */}
        {savedSuccess && (
          <div className="success-message">
            ✅ Match saved successfully!
            {usingSupabaseWrite
              ? " Leaderboards are refreshed automatically for 2026+ seasons."
              : " Run sync-stats to update leaderboards."}
          </div>
        )}

        {/* Generated JSON Output */}
        {generatedJson && (
          <div className="json-output">
            <div className="json-header">
              <h4>Generated Match JSON</h4>
              <button 
                className={`copy-btn ${copySuccess ? 'copied' : ''}`}
                onClick={handleCopy}
              >
                {copySuccess ? "✓ Copied!" : "📋 Copy"}
              </button>
            </div>
            <pre>{generatedJson}</pre>
            <div className="json-instructions">
              {usingSupabaseWrite ? (
                <p>
                  <strong>Option 1:</strong> Click "Save Match" to write directly to Supabase.
                </p>
              ) : (
                <>
                  <p>
                    <strong>Option 1:</strong> Click "Save Match" to save directly (requires local server)
                  </p>
                  <p>
                    <strong>Option 2:</strong> Copy the JSON and run:
                    <code>echo 'JSON_HERE' | node scripts/process-match.js</code>
                  </p>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

