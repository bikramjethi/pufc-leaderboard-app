import { useEffect } from "react";
import "./LoginModal.css";

const TOAST_MS = 5000;

/** A short "Hi <name>, thanks for logging in" notice that removes itself. */
export const WelcomeToast = ({ name, onDone }) => {
  useEffect(() => {
    const timer = window.setTimeout(onDone, TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [onDone]);

  return (
    <div className="welcome-toast" role="status" aria-live="polite">
      <span className="welcome-toast-emoji" aria-hidden="true">
        👋
      </span>
      <span>
        Hi {name}, thanks for logging in!
      </span>
      <button type="button" className="welcome-toast-close" onClick={onDone} aria-label="Dismiss">
        ✕
      </button>
    </div>
  );
};
