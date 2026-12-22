import { DEFAULT_PERSONALIZATION, PERSONALIZATION_KEY, parsePersonalization } from "../../utils/personalization.js";
import { fetchAppConfig, upsertAppConfig } from "./data";

/** The saved personalization settings (defaults where nothing is saved yet). */
export const fetchPersonalization = async () => parsePersonalization(await fetchAppConfig(PERSONALIZATION_KEY));

/** Saves the Year in Review settings ({ enabled, year }); staff only (the database refuses anyone else). */
export const saveYearInReviewSettings = async ({ enabled, year }) => {
  const next = parsePersonalization({ yearInReview: { enabled: Boolean(enabled), year: Number(year) } });
  await upsertAppConfig({ key: PERSONALIZATION_KEY, value: next });
  return next;
};

export { DEFAULT_PERSONALIZATION };
