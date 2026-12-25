import { useCallback, useEffect, useState } from "react";
import { isSupabaseConfigured } from "../lib/supabaseClient";
import { fetchPlayerPhotos, getPlayerPhotoUrl } from "../services/supabase/data";
import { getPlayerPhotos, setPlayerPhotos, subscribePlayerPhotos } from "../services/playerPhotosStore";
import { getPlayerImage } from "../utils/playerImages.js";
import { normalizeName } from "../utils/member-match.js";

let fetchInFlight = null;
let loaded = false;

/**
 * A resolver for player pictures: `photoFor(name)` is the player's uploaded profile photo (the latest one,
 * from the database) and falls back to `fallbackUrl` (if given), then to the built-in picture in the code, so it also works offline or
 * before the photos have loaded. Call it once per component and use it for every image.
 */
export const usePlayerPhotos = () => {
  const [photos, setPhotos] = useState(getPlayerPhotos());

  useEffect(() => subscribePlayerPhotos(setPhotos), []);

  useEffect(() => {
    if (!isSupabaseConfigured || loaded || fetchInFlight) return;
    fetchInFlight = fetchPlayerPhotos()
      .then((rows) => {
        setPlayerPhotos(rows);
        loaded = true;
      })
      .catch(() => {}) // keep the built-in pictures
      .finally(() => {
        fetchInFlight = null;
      });
  }, []);

  return useCallback(
    (name, fallbackUrl = "") => getPlayerPhotoUrl(photos.get(normalizeName(name))) || fallbackUrl || getPlayerImage(name),
    [photos]
  );
};
