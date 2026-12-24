import { useEffect, useState } from "react";
import { fetchTickerMessages } from "../services/supabase/data";
import { tickerMessages as builtInMessages } from "../ticker-messages.js";

/**
 * The leaderboard ticker messages, as { messages, ready }. They come from the ticker_messages table
 * (Admins Corner > Ticker). Only when the table is missing or cannot be read do the built-in
 * messages in src/ticker-messages.js stand in; an empty table means an empty ticker. `ready` stays
 * false until that is settled, so the ticker never flashes messages an admin has removed.
 */
export const useTickerMessages = () => {
  const [state, setState] = useState({ messages: [], ready: false });

  useEffect(() => {
    let cancelled = false;
    fetchTickerMessages()
      .then((rows) => (rows === null ? builtInMessages : rows.map((row) => row.message)))
      .catch(() => builtInMessages)
      .then((messages) => {
        if (!cancelled) setState({ messages, ready: true });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
};
