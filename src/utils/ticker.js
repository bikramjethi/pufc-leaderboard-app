/** A shuffled copy of the messages (Fisher-Yates); `random` is injectable for tests. */
export const shuffleMessages = (messages, random = Math.random) => {
  const shuffled = [...messages];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
};

/** What the admin typed, trimmed and with runs of whitespace collapsed; "" when blank. */
export const cleanTickerMessage = (text) => String(text ?? "").replace(/\s+/g, " ").trim();
