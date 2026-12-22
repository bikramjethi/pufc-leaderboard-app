import { useEffect, useSyncExternalStore } from "react";
import {
  getBackgroundAudioState,
  initBackgroundAudio,
  subscribeBackgroundAudio,
  toggleBackgroundAudio,
} from "../services/backgroundAudio.js";

/** The site's background music (see services/backgroundAudio.js). Returns { available, on, waiting, toggle }. */
export const useBackgroundAudio = () => {
  const state = useSyncExternalStore(subscribeBackgroundAudio, getBackgroundAudioState);
  useEffect(() => {
    initBackgroundAudio();
  }, []);
  return { ...state, toggle: toggleBackgroundAudio };
};
