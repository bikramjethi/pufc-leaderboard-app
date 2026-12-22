import { MONTH_NAMES, MONTH_SHORT } from "./matches.js";

/**
 * The slide catalog, in the order slides are shown. Each entry has `qualifies(ctx)` (does this
 * player get it?) and `build(ctx)` (its content). There is no cap: a player gets every slide they
 * qualify for. `ctx` = { year, p (the player's year), squad, season, awards, archetype }.
 * A slide is plain data: { id, headline, text, data }; the screen decides how to draw each id.
 */

const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

const ordinal = (n) => {
  const tail = n % 100;
  if (tail >= 11 && tail <= 13) return `${n}th`;
  return `${n}${{ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th"}`;
};

export const formatDay = (ts) => `${new Date(ts).getUTCDate()} ${MONTH_SHORT[new Date(ts).getUTCMonth()]}`;

const score = (game) => (game.goalsFor === null ? "" : `${game.goalsFor}-${game.goalsAgainst}`);
const resultWord = (game) => ({ W: "won", D: "drew", L: "lost" })[game.result] ?? "played";
const percent = (value) => Math.round(value * 100);

/** Twelve month cards: a number where the player played, "–" where they missed a month the group played, grey where nobody played. */
const monthCells = (p, season, valueByMonth) =>
  MONTH_SHORT.map((label, month) => {
    if (season.monthGames[month] === 0) return { month, label, state: "nogames", value: null, display: "" };
    if (p.monthly.played[month] === 0) return { month, label, state: "missed", value: null, display: "–" };
    return { month, label, state: "played", value: valueByMonth[month], display: String(valueByMonth[month]) };
  });

const monthsMessage = (activeMonths, availableMonths, inProgress) => {
  const when = inProgress ? "so far this year" : "this year";
  if (availableMonths === 12 && activeMonths === 12) return "🏆 You were active all 12 months. Congratulations!";
  if (activeMonths === availableMonths) return `🏆 You were active in every month we played (${activeMonths} of ${availableMonths}). Congratulations!`;
  const outOf = availableMonths === 12 ? "12 months" : `the ${availableMonths} months we played`;
  if (activeMonths / availableMonths >= 0.5) return `Congratulations, you played in ${activeMonths} of ${outOf} ${when}.`;
  return `You played in ${activeMonths} of ${outOf} ${when}. Every game counts, see you next year!`;
};

const peak = (values) => {
  const best = Math.max(...values);
  return { best, months: values.flatMap((value, month) => (value === best ? [month] : [])) };
};

const joinNames = (months) => months.map((month) => MONTH_NAMES[month]).join(" and ");

const percentileLines = ({ p, squad }) => {
  if (squad.size < 5) return [];
  const candidates = [
    { id: "games", standing: squad.standing(p.name, (x) => x.games), line: (s) => `You played more games than ${s.percentile}% of the squad.`, top: "You played more games than anyone in the squad." },
    p.goals > 0 && { id: "goals", standing: squad.standing(p.name, (x) => x.goals), line: (s) => `You scored more goals than ${s.percentile}% of the squad.`, top: "You scored more goals than anyone in the squad." },
    p.isDefender && p.cleanSheets > 0 && { id: "cleanSheets", standing: squad.standing(p.name, (x) => (x.isDefender ? x.cleanSheets : null)), line: (s) => `You kept more clean sheets than ${s.percentile}% of the other defenders.`, top: "You kept more clean sheets than any other defender." },
    p.ratedGames >= 8 && { id: "winRate", standing: squad.standing(p.name, (x) => (x.ratedGames >= 8 ? x.winRate : null)), line: (s) => `Your win rate beat ${s.percentile}% of the regulars.`, top: "You had the best win rate among the regulars." },
  ].filter(Boolean);
  return candidates
    .filter((c) => c.standing && c.standing.percentile >= 50)
    .sort((a, b) => b.standing.percentile - a.standing.percentile)
    .slice(0, 3)
    .map((c) => ({ id: c.id, rank: c.standing.rank, of: c.standing.of, percentile: c.standing.percentile, text: c.standing.rank === 1 ? c.top : c.line(c.standing) }));
};

const SLIDES = [
  {
    id: "intro",
    qualifies: () => true,
    build: ({ year, p }) => ({
      headline: `Your ${year} on the pitch`,
      text: `${plural(p.games, "game")} this year. Let's look back.`,
      data: { year, games: p.games },
    }),
  },
  {
    id: "numbers",
    qualifies: () => true,
    build: ({ p }) => ({
      headline: "Your year in numbers",
      text: `${plural(p.games, "game")}, ${p.wins} won, ${p.draws} drawn, ${p.losses} lost.`,
      data: {
        games: p.games, wins: p.wins, draws: p.draws, losses: p.losses, winRate: p.winRate === null ? null : percent(p.winRate),
        goals: p.goals, cleanSheets: p.cleanSheets, attendancePercent: percent(p.attendanceRate),
      },
    }),
  },
  {
    id: "months-played",
    qualifies: () => true,
    build: ({ p, season }) => {
      const cells = monthCells(p, season, p.monthly.played);
      const active = cells.filter((cell) => cell.state === "played").length;
      const available = cells.filter((cell) => cell.state !== "nogames").length;
      return {
        headline: "Games by month",
        text: monthsMessage(active, available, season.inProgress),
        data: { cells, activeMonths: active, availableMonths: available },
      };
    },
  },
  {
    id: "busiest-month",
    qualifies: ({ p }) => p.games >= 3 && Math.max(...p.monthly.played) >= 2,
    build: ({ p }) => {
      const { best, months } = peak(p.monthly.played);
      return {
        headline: "Your busiest month",
        text: `You played the most games in ${joinNames(months)}: ${best}.`,
        data: { months, games: best },
      };
    },
  },
  {
    id: "months-goals",
    qualifies: ({ p }) => p.goals > 0,
    build: ({ p, season }) => {
      const { best, months } = peak(p.monthly.goals);
      return {
        headline: "Goals by month",
        text: `Best month: ${joinNames(months)} with ${plural(best, "goal")}. ${plural(p.goals, "goal")} in total.`,
        data: { cells: monthCells(p, season, p.monthly.goals), bestMonths: months, best, total: p.goals },
      };
    },
  },
  {
    id: "first-goal",
    qualifies: ({ p }) => p.firstGoalGame !== null,
    build: ({ p }) => {
      const game = p.firstGoalGame;
      const number = p.gameList.indexOf(game) + 1;
      const more = p.goals - game.goals;
      return {
        headline: "The first one",
        text: `Your first goal of the year came on ${formatDay(game.ts)}, in your ${ordinal(number)} game.${more > 0 ? ` ${more} more followed.` : ""}`,
        data: { ts: game.ts, gameNumber: number, goals: game.goals },
      };
    },
  },
  {
    id: "best-match",
    qualifies: ({ p }) => p.bestMatch !== null && p.bestMatch.goals >= 2,
    build: ({ p }) => {
      const game = p.bestMatch;
      return {
        headline: "Your best match",
        text: `${plural(game.goals, "goal")} on ${formatDay(game.ts)}${game.goalsFor === null ? "" : `, and your side ${resultWord(game)} ${score(game)}`}.`,
        data: { ts: game.ts, goals: game.goals, result: game.result, score: score(game) },
      };
    },
  },
  {
    id: "hat-tricks",
    qualifies: ({ p }) => p.hatTricks >= 1,
    build: ({ p }) => {
      const dates = p.gameList.filter((game) => game.goals >= 3).map((game) => ({ ts: game.ts, goals: game.goals }));
      return {
        headline: "Hat-trick club",
        text: `${plural(p.hatTricks, "hat-trick")}. The first came on ${formatDay(dates[0].ts)}.`,
        data: { hatTricks: p.hatTricks, dates },
      };
    },
  },
  {
    id: "scoring-streak",
    qualifies: ({ p }) => p.streaks.scoring.length >= 3,
    build: ({ p }) => {
      const { length, start, end } = p.streaks.scoring;
      return {
        headline: "On fire",
        text: `You scored in ${length} games in a row, from ${formatDay(p.gameList[start].ts)} to ${formatDay(p.gameList[end].ts)}.`,
        data: { length, from: p.gameList[start].ts, to: p.gameList[end].ts },
      };
    },
  },
  {
    id: "months-clean-sheets",
    qualifies: ({ p }) => p.isDefender && p.cleanSheets > 0,
    build: ({ p, season }) => {
      const { best, months } = peak(p.monthly.cleanSheets);
      return {
        headline: "Clean sheets by month",
        text: `${plural(p.cleanSheets, "clean sheet")} in all. Best month: ${joinNames(months)} with ${best}.`,
        data: { cells: monthCells(p, season, p.monthly.cleanSheets), bestMonths: months, best, total: p.cleanSheets },
      };
    },
  },
  {
    id: "the-wall",
    qualifies: ({ p }) => p.isDefender && p.cleanSheets >= 1,
    build: ({ p }) => ({
      headline: "The wall",
      text: `${plural(p.defenceGames, "game")} in defence${p.avgConceded === null ? "" : `, ${p.avgConceded.toFixed(1)} goals conceded per game`}.`,
      data: { defenceGames: p.defenceGames, cleanSheets: p.cleanSheets, avgConceded: p.avgConceded },
    }),
  },
  {
    id: "attendance-streak",
    qualifies: ({ p }) => p.streaks.attendance.length >= 3,
    build: ({ p, season }) => {
      const { length, start, end } = p.streaks.attendance;
      return {
        headline: "Never missed a beat",
        text: `${length} group matches in a row, from ${formatDay(season.matches[start].ts)} to ${formatDay(season.matches[end].ts)}.`,
        data: { length, from: season.matches[start].ts, to: season.matches[end].ts },
      };
    },
  },
  {
    id: "comeback",
    qualifies: ({ p }) => p.biggestBreak !== null,
    build: ({ p }) => {
      const { missed, weeks, comeback } = p.biggestBreak;
      return {
        headline: "Welcome back",
        text: `After ${plural(weeks, "week")} away (${plural(missed, "match", "matches")} missed) you returned on ${formatDay(comeback.ts)}${comeback.goals > 0 ? ` and scored ${comeback.goals}` : ""}.`,
        data: { missed, weeks, ts: comeback.ts, goals: comeback.goals },
      };
    },
  },
  {
    id: "win-streak",
    qualifies: ({ p }) => p.streaks.winning.length >= 3,
    build: ({ p }) => {
      const { length, start, end } = p.streaks.winning;
      return {
        headline: "Winning run",
        text: `${length} wins in a row, from ${formatDay(p.gameList[start].ts)} to ${formatDay(p.gameList[end].ts)}.`,
        data: { length, from: p.gameList[start].ts, to: p.gameList[end].ts },
      };
    },
  },
  {
    id: "unbeaten-run",
    qualifies: ({ p }) => p.streaks.unbeaten.length >= 5 && p.streaks.unbeaten.length > p.streaks.winning.length,
    build: ({ p }) => {
      const { length, start, end } = p.streaks.unbeaten;
      return {
        headline: "Unbeaten",
        text: `${length} games without a defeat, from ${formatDay(p.gameList[start].ts)} to ${formatDay(p.gameList[end].ts)}.`,
        data: { length, from: p.gameList[start].ts, to: p.gameList[end].ts },
      };
    },
  },
  {
    id: "biggest-win",
    qualifies: ({ p }) => p.biggestWin !== null,
    build: ({ p }) => {
      const game = p.biggestWin;
      const by = game.goalsFor - game.goalsAgainst;
      return {
        headline: "Your biggest win",
        text: `${by === 1 ? "A narrow one" : `By ${plural(by, "goal")}`}: your side won ${score(game)} on ${formatDay(game.ts)}${game.goals > 0 ? `, and you scored ${game.goals}` : ""}.`,
        data: { ts: game.ts, score: score(game), margin: by, goals: game.goals },
      };
    },
  },
  {
    id: "heaviest-loss",
    qualifies: ({ p }) => p.heaviestLoss !== null,
    build: ({ p }) => {
      const game = p.heaviestLoss;
      const by = game.goalsAgainst - game.goalsFor;
      return {
        headline: "The toughest day",
        text: `${by === 1 ? "Your closest heartbreak" : "Your heaviest defeat"}: ${score(game)} on ${formatDay(game.ts)}${game.goals > 0 ? `, even with your ${plural(game.goals, "goal")}` : ""}. It only goes up from here.`,
        data: { ts: game.ts, score: score(game), margin: by, goals: game.goals },
      };
    },
  },
  {
    id: "day-split",
    qualifies: ({ p }) => {
      if (p.games < 6) return false;
      const weekend = p.weekendGames / p.games;
      return weekend >= 0.7 || weekend <= 0.3 || (p.games >= 8 && Math.min(weekend, 1 - weekend) >= 0.3);
    },
    build: ({ p }) => {
      const weekend = p.weekendGames / p.games;
      const text =
        weekend >= 0.7 ? `A weekend warrior: ${p.weekendGames} of your ${p.games} games were at the weekend.`
        : weekend <= 0.3 ? `A midweek regular: ${p.midweekGames} of your ${p.games} games were on a weeknight.`
        : `You do both: ${p.weekendGames} weekend and ${p.midweekGames} midweek games.`;
      return { headline: "Weekend or weeknight?", text, data: { weekend: p.weekendGames, midweek: p.midweekGames } };
    },
  },
  {
    id: "positions",
    qualifies: ({ p }) => p.topPosition !== null,
    build: ({ p }) => ({
      headline: p.positions.length >= 4 ? "Mr Versatile" : "Your spot on the pitch",
      text:
        p.positions.length >= 4
          ? `You played ${p.positions.length} different positions, most often ${p.topPosition.position}.`
          : `Your home was ${p.topPosition.position}: ${p.topPosition.games} of your ${p.games} games.`,
      data: { positions: p.positions },
    }),
  },
  {
    id: "lucky-charm",
    qualifies: ({ p, squad }) => p.ratedGames >= 10 && p.winRate >= 0.6 && squad.medianWinRate !== null && p.winRate >= squad.medianWinRate + 0.08,
    build: ({ p, squad }) => ({
      headline: "Lucky charm",
      text: `Your side won ${percent(p.winRate)}% of the games you played. The squad's typical regular wins ${percent(squad.medianWinRate)}%.`,
      data: { winRate: percent(p.winRate), squadMedian: percent(squad.medianWinRate) },
    }),
  },
  {
    id: "partners",
    qualifies: ({ p }) => p.partners.length > 0,
    build: ({ p }) => ({
      headline: "Your partners in crime",
      text: `You won most with ${p.partners[0].name}: ${p.partners[0].wins} wins in ${plural(p.partners[0].games, "game")} together.`,
      data: { partners: p.partners },
    }),
  },
  {
    id: "nemesis",
    qualifies: ({ p }) => p.nemeses.length > 0,
    build: ({ p }) => ({
      headline: "Your nemesis",
      text: `${p.nemeses[0].name}'s side beat yours ${p.nemeses[0].losses} times in ${plural(p.nemeses[0].games, "game")}. Revenge awaits.`,
      data: { nemeses: p.nemeses },
    }),
  },
  {
    id: "own-goals",
    qualifies: ({ p }) => p.ownGoals >= 1,
    build: ({ p }) => ({
      headline: "We don't talk about it",
      text: `${plural(p.ownGoals, "own goal")}${p.firstOwnGoalGame ? `, the first on ${formatDay(p.firstOwnGoalGame.ts)}` : ""}. Every great player has a few. Moving on!`,
      data: { ownGoals: p.ownGoals, ts: p.firstOwnGoalGame?.ts ?? null },
    }),
  },
  {
    id: "full-houses",
    qualifies: ({ p }) => p.fullHouseGames >= 2,
    build: ({ p }) => ({
      headline: "Full house",
      text: `You were there for ${p.fullHouseGames} full-house games, when everyone showed up.`,
      data: { count: p.fullHouseGames },
    }),
  },
  {
    id: "rankings",
    qualifies: (ctx) => percentileLines(ctx).length > 0,
    build: (ctx) => {
      const lines = percentileLines(ctx);
      return { headline: "How you compare", text: lines[0].text, data: { lines } };
    },
  },
  {
    id: "every-game-counts",
    qualifies: ({ p }) => p.games < 8,
    build: ({ p }) => ({
      headline: "Every game counts",
      text: p.games === 1 ? "You played one game this year, and the team was better for it." : `${p.games} games this year. Every one of them made the squad stronger.`,
      data: { games: p.games },
    }),
  },
  {
    id: "first-and-last",
    qualifies: () => true,
    build: ({ p }) => {
      const { firstGame: first, lastGame: last } = p;
      return {
        headline: p.games === 1 ? "Your match" : "Opening day and the latest",
        text:
          p.games === 1
            ? `Your one game this year was on ${formatDay(first.ts)}.`
            : `You started on ${formatDay(first.ts)} and your latest game was ${formatDay(last.ts)}.`,
        data: { first: { ts: first.ts, goals: first.goals }, last: { ts: last.ts, goals: last.goals } },
      };
    },
  },
  {
    id: "awards",
    qualifies: ({ awards }) => awards.length > 0,
    build: ({ awards }) => ({
      headline: awards.length === 1 ? "You won an award" : `You won ${awards.length} awards`,
      text: awards.map((award) => award.title).join(", "),
      data: { awards },
    }),
  },
  {
    id: "archetype",
    qualifies: () => true,
    build: ({ archetype }) => ({ headline: archetype.title, text: archetype.blurb, data: archetype }),
  },
  {
    id: "squad-recap",
    qualifies: () => true,
    build: ({ squad, year }) => ({
      headline: `The squad in ${year}`,
      text: `${plural(squad.totals.matches, "match", "matches")}, ${plural(squad.totals.goals, "goal")}, ${plural(squad.size, "player")}.`,
      data: {
        matches: squad.totals.matches, goals: squad.totals.goals, players: squad.size, hatTricks: squad.totals.hatTricks,
        topScorers: squad.topScorers,
        matchOfYear: squad.matchOfYear && { ts: squad.matchOfYear.ts, scoreline: squad.matchOfYear.scoreline, totalGoals: squad.matchOfYear.totalGoals },
      },
    }),
  },
  {
    id: "poster",
    qualifies: () => true,
    build: ({ year, p, archetype, awards, slidesSoFar }) => {
      const active = slidesSoFar.find((slide) => slide.id === "months-played")?.data.activeMonths ?? 0;
      return {
        headline: `${p.name}'s ${year}`,
        text: archetype.title,
        data: {
          archetype, games: p.games, wins: p.wins, draws: p.draws, losses: p.losses, goals: p.goals, cleanSheets: p.cleanSheets,
          activeMonths: active, awards: awards.map((award) => award.title),
        },
      };
    },
  },
];

/** Every slide this player qualifies for, in catalog order. */
export const buildSlides = (ctx) => {
  const slides = [];
  SLIDES.forEach((entry) => {
    if (!entry.qualifies(ctx)) return;
    slides.push({ id: entry.id, ...entry.build({ ...ctx, slidesSoFar: slides }) });
  });
  return slides;
};
