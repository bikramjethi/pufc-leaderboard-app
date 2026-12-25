import { useEffect, useState } from "react";
import { fetchBirthdayCelebrations } from "../services/supabase/data";
import { celebrationFor, celebrationTexts } from "../utils/birthdays.js";

/**
 * Today's birthday celebration (set up in Admins Corner > Birthdays) as { key, name, greeting, rondo },
 * or null. `key` is today's date, so a dismissal or "already said it" only lasts for the day. If the
 * table is missing or cannot be read there is simply no celebration. Open to guests.
 */
export const useTodaysCelebration = () => {
  const [celebration, setCelebration] = useState(null);

  useEffect(() => {
    let cancelled = false;
    fetchBirthdayCelebrations()
      .then((rows) => {
        const today = new Date();
        const row = rows ? celebrationFor(rows, today) : null;
        if (!cancelled) {
          const key = `${today.getFullYear()}-${today.getMonth() + 1}-${today.getDate()}`;
          setCelebration(row ? { key, ...celebrationTexts(row) } : null);
        }
      })
      .catch(() => {}); // no celebration rather than an error on every page
    return () => {
      cancelled = true;
    };
  }, []);

  return celebration;
};
