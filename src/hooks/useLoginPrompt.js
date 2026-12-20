import { useCallback, useEffect, useRef, useState } from "react";

export const LOGIN_PROMPT_DELAY_MS = 30_000;
const DISMISSED_KEY = "pufc-login-prompt-dismissed";

// Storage can throw (private mode, blocked cookies). Failing to remember a choice must never
// break the page, so a failed read means "not dismissed" and a failed write is ignored.
const readDismissed = () => {
  try {
    return window.localStorage.getItem(DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
};

const writeDismissed = () => {
  try {
    window.localStorage.setItem(DISMISSED_KEY, "1");
  } catch {
    // ignore: the prompt may come back on the next visit
  }
};

/**
 * Controls the login modal.
 *
 * - `open()` always works (the header Log in button).
 * - After LOGIN_PROMPT_DELAY_MS the modal opens by itself, once per page load, and only for a
 *   visitor who is signed out and has never dismissed it.
 * - `dismiss()` (cross, Esc, backdrop) remembers the choice in localStorage for good, so the
 *   prompt never interrupts that visitor again. `close()` hides it without remembering anything
 *   (used after a successful login).
 *
 * `canPrompt` must be true only once the session has resolved as signed out, so a returning
 * member whose session is still being restored is not prompted.
 */
export const useLoginPrompt = ({ canPrompt }) => {
  const [isOpen, setIsOpen] = useState(false);
  // Set when the timer fires, not when it starts, so React StrictMode's mount/unmount/mount in
  // development cannot swallow the timer.
  const firedRef = useRef(false);

  useEffect(() => {
    if (!canPrompt || firedRef.current || readDismissed()) return undefined;
    const timer = window.setTimeout(() => {
      firedRef.current = true;
      if (!readDismissed()) setIsOpen(true);
    }, LOGIN_PROMPT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [canPrompt]);

  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);
  const dismiss = useCallback(() => {
    writeDismissed();
    setIsOpen(false);
  }, []);

  return { isOpen, open, close, dismiss };
};
