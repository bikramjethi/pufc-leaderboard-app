import { fetchPlayerProfiles } from "./supabase/data.js";
import { setPlayerProfiles } from "./playerProfilesStore.js";

/** Reload player profiles from Supabase into the shared store every tab reads from. */
export const refreshPlayerProfiles = async () => {
  const rows = await fetchPlayerProfiles();
  setPlayerProfiles(rows);
  return rows;
};
