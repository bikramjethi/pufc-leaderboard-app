import { entry, makeBadge } from "./rank.js";

/** Badges from recognition: Hall of Fame and the annual Ballon d'Or. */

/** Ballon d'Or places that earn a badge: 1 = winner, 2 = runner-up. */
export const BALLON_DOR_BADGE_TOP = 2;

export const buildAwardBadges = ({ awards, hallOfFame }) => {
  const out = [];

  (hallOfFame ?? []).forEach((member) => {
    out.push(
      entry(member?.name, makeBadge("hallOfFame", {
        season: member?.inductionYear ?? null,
        value: member?.achievements ?? [],
      }))
    );
  });

  // Each year's list is the podium in order: the first entry won, the second was runner-up.
  (awards ?? []).forEach((record) => {
    (record?.ballonDorWinners ?? []).slice(0, BALLON_DOR_BADGE_TOP).forEach((winner, index) => {
      if (!winner?.playerName?.trim()) return;
      out.push(entry(winner.playerName, makeBadge("ballonDor", { season: record.year, rank: index + 1 })));
    });
  });

  return out;
};
