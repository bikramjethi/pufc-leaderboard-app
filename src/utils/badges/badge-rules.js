/**
 * The numbers behind the badges, in one place: the builders in this folder award badges with them
 * and the Badge Library explains and tracks progress with the same values.
 */

/** Scorer ranks that earn a badge (1 = top scorer, ties share a rank). */
export const SCORER_BADGE_TOP = 3;
/** Attendance ranks that earn a badge (1 = most games played that season). */
export const ATTENDANCE_BADGE_TOP = 3;
/** Season win rate and goals per match only count with at least this many matches played. */
export const RATE_BADGE_MIN_MATCHES = 20;
/** Career totals needed for each tier, best first. */
export const HAT_TRICK_TIERS = [10, 5, 1];
export const EVER_PRESENT_TIERS = [200, 100, 50];
/** Career goals between goal-milestone badges: 50G, 100G, 150G, ... with no upper limit. */
export const GOAL_MILESTONE_STEP = 50;
/** The highest milestone a career total has reached (300 for 312 goals), or 0 below the first. */
export const goalMilestone = (totalGoals) => Math.floor((Number(totalGoals) || 0) / GOAL_MILESTONE_STEP) * GOAL_MILESTONE_STEP;

/** Share of the season's games needed for Iron man. */
export const IRON_MAN_MIN_SHARE = 0.9;
/** Share-based badges wait until the season has at least this many games on record. */
export const IRON_MAN_MIN_SEASON_GAMES = 10;

/** A defender needs this many defender appearances in a season to win the badge (the tab shows 5). */
export const DEFENDER_BADGE_MIN_MATCHES = 10;
/** Goals needed to win "top scorer of the month" / "of the week" / "match day hero" (the most goals in the period, at least this many; ties share). */
export const SCORER_MONTH_MIN_GOALS = 3;
export const SCORER_WEEK_MIN_GOALS = 2;
export const MATCH_HERO_MIN_GOALS = 2;
/** Shortest run of consecutive weeks that earns the streak badge. */
export const STREAK_BADGE_MIN_WEEKS = 4;
/** Appearances with a listed position before Utility + is awarded. */
export const UTILITY_MIN_APPEARANCES = 10;

/** Picks needed before a teammate-pick badge (Partner in crime, First pick, ...) is awarded. */
export const PICK_BADGE_MIN_VOTES = 2;
/** Ballon d'Or places that earn a badge: 1 = winner, 2 = runner-up. */
export const BALLON_DOR_BADGE_TOP = 2;
