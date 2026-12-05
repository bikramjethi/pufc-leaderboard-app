import { applyRemoteConfigOverride } from "../leaderboard-config.js";
import { fetchAppConfig } from "./supabase/data.js";

const CONFIG_KEY = "leaderboard";
const CACHE_KEY = "pufc-remote-config-v1";

/** How long startup may wait for Supabase before booting with what it has. */
const WAIT_WITHOUT_CACHE_MS = 2000;
const WAIT_WITH_CACHE_MS = 500;

const TIMED_OUT = Symbol("timed-out");

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export const readCachedConfig = () => {
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY));
    return isPlainObject(cached) ? cached : null;
  } catch {
    return null;
  }
};

export const writeCachedConfig = (value) => {
  try {
    if (isPlainObject(value)) {
      localStorage.setItem(CACHE_KEY, JSON.stringify(value));
    } else {
      localStorage.removeItem(CACHE_KEY);
    }
  } catch {
    // Storage full or blocked: caching is an optimisation, never a requirement.
  }
};

const delay = (ms) => new Promise((resolve) => setTimeout(() => resolve(TIMED_OUT), ms));

/**
 * Apply the remote config override without letting a slow Supabase block first paint.
 *
 * - Fast Supabase: the fresh value wins, exactly like before.
 * - Slow or failing Supabase: boot with the last cached value (or local defaults).
 *   The in-flight request keeps running and refreshes the cache for the next visit.
 */
export const bootstrapRemoteConfig = async () => {
  const cached = readCachedConfig();

  const request = fetchAppConfig(CONFIG_KEY).then((value) => {
    writeCachedConfig(value);
    return value;
  });
  // Swallow late rejections so a timed-out request never becomes an unhandled error.
  request.catch(() => {});

  const budget = cached ? WAIT_WITH_CACHE_MS : WAIT_WITHOUT_CACHE_MS;
  let remote;
  try {
    remote = await Promise.race([request, delay(budget)]);
  } catch {
    remote = TIMED_OUT;
  }

  const config = remote === TIMED_OUT ? cached : remote;
  if (isPlainObject(config)) applyRemoteConfigOverride(config);
};
