import { useEffect, useRef, useState } from "react";

/**
 * Shared "static-first, swap-later" data loader, made explicit about loading
 * state instead of silently swapping stale bundled data for live data.
 *
 * For every season where `isSeasonRemote(season)` is true, calls
 * `fetcher(season)` and waits for all of them before flipping `isLoading`
 * to false. Seasons that aren't remote are ignored entirely (no live
 * fetch needed -- those stay on whatever static data the caller already
 * has, since there's nothing to go stale).
 *
 * It reloads only when the list of seasons changes (compared by content), never because the caller
 * passed a new function instance on a re-render: `isSeasonRemote` and `fetcher` are read through a
 * ref. (Depending on them directly made an inline arrow function refetch in an endless loop.)
 *
 * @param {object} options
 * @param {string[]} options.seasons - Season keys relevant to this view.
 * @param {(season: string) => boolean} options.isSeasonRemote - Whether a season should be fetched live.
 * @param {(season: string) => Promise<any>} options.fetcher - Resolves to that season's live data.
 * @returns {{ dataBySeason: Record<string, any>, isLoading: boolean }}
 */
export function useRemoteSeasonResource({ seasons, isSeasonRemote, fetcher }) {
  const [dataBySeason, setDataBySeason] = useState({});
  const [isLoading, setIsLoading] = useState(() => seasons.some(isSeasonRemote));

  const latest = useRef({ isSeasonRemote, fetcher });
  useEffect(() => {
    latest.current = { isSeasonRemote, fetcher };
  });
  const seasonsKey = seasons.join("|");

  useEffect(() => {
    const { isSeasonRemote: isRemote, fetcher: fetchSeason } = latest.current;
    const remoteSeasons = (seasonsKey ? seasonsKey.split("|") : []).filter(isRemote);
    if (remoteSeasons.length === 0) {
      setDataBySeason({});
      setIsLoading(false);
      return;
    }

    let isActive = true;
    setIsLoading(true);

    Promise.all(
      remoteSeasons.map((season) =>
        fetchSeason(season)
          .then((data) => [season, data])
          .catch(() => [season, null])
      )
    ).then((entries) => {
      if (!isActive) return;
      const next = {};
      entries.forEach(([season, data]) => {
        if (data != null) next[season] = data;
      });
      setDataBySeason(next);
      setIsLoading(false);
    });

    return () => {
      isActive = false;
    };
  }, [seasonsKey]);

  return { dataBySeason, isLoading };
}
