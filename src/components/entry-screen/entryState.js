import { config } from "../../leaderboard-config.js";

const SEEN_KEY = "pufc-entered"; // sessionStorage: show the entry screen once per visit

const alreadyEntered = () => {
  try {
    return window.sessionStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return false;
  }
};

export const rememberEntered = () => {
  try {
    window.sessionStorage.setItem(SEEN_KEY, "1");
  } catch {
    // Private mode: the screen simply shows again on the next load.
  }
};

/** True when the entry screen should be shown on this page load (config flag, once per visit). */
export const entryScreenWanted = () => config.ENTRY_SCREEN?.enabled !== false && !alreadyEntered();

