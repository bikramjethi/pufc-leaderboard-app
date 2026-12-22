import { reviewEndDate } from "./year-review/index.js";

/**
 * Settings for the personal features (Admins Corner -> Personalization), kept in the app_config row
 * "personalization". A missing row or a bad value falls back to these defaults: the Year in Review is
 * on and set to 2026.
 */
export const PERSONALIZATION_KEY = "personalization";

export const MIN_REVIEW_YEAR = 2024;
export const MAX_REVIEW_YEAR = 2100;

export const DEFAULT_PERSONALIZATION = { yearInReview: { enabled: true, year: 2026 } };

const toYear = (value) => {
  const year = Number(value);
  return Number.isInteger(year) && year >= MIN_REVIEW_YEAR && year <= MAX_REVIEW_YEAR ? year : null;
};

/** Reads the saved value (any shape) into complete settings; anything unusable keeps its default. */
export const parsePersonalization = (value) => {
  const saved = value && typeof value === "object" ? value.yearInReview : null;
  const defaults = DEFAULT_PERSONALIZATION.yearInReview;
  return {
    yearInReview: {
      enabled: typeof saved?.enabled === "boolean" ? saved.enabled : defaults.enabled,
      year: toYear(saved?.year) ?? defaults.year,
    },
  };
};

/** First problem with the Year in Review settings, or "" when they can be saved. */
export const validateYearInReview = ({ year }) =>
  toYear(year) === null ? `Enter a year between ${MIN_REVIEW_YEAR} and ${MAX_REVIEW_YEAR}.` : "";

/** "31 January 2027": the last day the review is offered for `year`. */
export const describeReviewEnd = (year) =>
  toYear(year) === null
    ? ""
    : reviewEndDate(year).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
