import { computeAwards } from "./awards.js";
import { pickArchetype } from "./archetype.js";
import { normalizeName } from "../member-match.js";
import { prepareSeason } from "./matches.js";
import { buildSlides } from "./slides.js";
import { computeSquad } from "./squad-year.js";

/**
 * Year in Review engine. Pure: give it a season's matches and a member's player name, get back the
 * slides that member qualifies for. Nothing is tied to one year; pass any `year`.
 */

/** The last day the review is offered: 31 January of the following year. */
export const reviewEndDate = (year) => new Date(Date.UTC(Number(year) + 1, 0, 31, 23, 59, 59));

/**
 * True while the review should be offered: it is switched on, a year is set, and `now` is not past
 * the end date. There is no start date: once an admin sets the year it shows (year to date).
 */
export const isReviewActive = ({ enabled, year, now = new Date() }) =>
  Boolean(enabled) && Number.isFinite(Number(year)) && Number(year) > 0 && new Date(now).getTime() <= reviewEndDate(year).getTime();

/**
 * Works out the squad once for a season. Reuse the result for several members (or re-renders)
 * through buildYearReview({ analysis, memberName }).
 */
export const analyzeSeason = ({ matches, year, today = new Date() }) => {
  const season = prepareSeason(matches, year, today);
  const squad = computeSquad(season);
  return { year: season.year, season, squad, awards: computeAwards(squad) };
};

/**
 * The member's review: { year, memberName, hasData, slides, archetype }. `hasData` is false when the
 * member played no valid match that year (slides is then empty). Pass either `matches` and `year`
 * (a season's match rows) or a ready `analysis`.
 */
export const buildYearReview = ({ matches, year, memberName, analysis = null, today = new Date() }) => {
  const { season, squad, awards, year: reviewYear } = analysis ?? analyzeSeason({ matches, year, today });
  const p = squad.get(memberName);
  if (!p) return { year: reviewYear, memberName, hasData: false, slides: [], archetype: null };

  const myAwards = awards.get(normalizeName(memberName)) ?? [];
  const archetype = pickArchetype(p);
  const slides = buildSlides({ year: reviewYear, p, squad, season, awards: myAwards, archetype });
  return { year: reviewYear, memberName: p.name, hasData: true, slides, archetype };
};
