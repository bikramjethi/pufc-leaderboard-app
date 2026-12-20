import { useEffect, useRef, useState } from "react";
import { signInWithPassword } from "../../services/supabase/auth";
import { resolveLoginEmail } from "../../utils/member-login.js";
import "./LoginModal.css";

const BAD_CREDENTIALS_MESSAGE = "That member ID and password don't match. Please check them and try again.";

const toFriendlyError = (error) => {
  const message = String(error?.message ?? "");
  if (/invalid login credentials/i.test(message)) return BAD_CREDENTIALS_MESSAGE;
  return message || "Could not log in. Please try again.";
};

/**
 * Member login. `onDismiss` is the visitor saying "not now" (cross, Esc, backdrop click);
 * `onSignedIn` fires after a successful login. The session itself is picked up app-wide
 * through the auth state change, so nothing needs to be returned here.
 */
export const LoginModal = ({ onDismiss, onSignedIn }) => {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const idInputRef = useRef(null);

  useEffect(() => {
    idInputRef.current?.focus();
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onDismiss();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onDismiss]);

  const canSubmit = !submitting && identifier.trim() !== "" && password !== "";

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!canSubmit) return;
    const email = resolveLoginEmail(identifier);
    if (!email) {
      setError("Enter your 7-digit member ID.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await signInWithPassword({ email, password });
      onSignedIn();
    } catch (e) {
      setError(toFriendlyError(e));
      setSubmitting(false);
    }
  };

  return (
    <div
      className="login-modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onDismiss();
      }}
    >
      <div className="login-modal" role="dialog" aria-modal="true" aria-labelledby="login-modal-title">
        <button type="button" className="login-modal-close" onClick={onDismiss} aria-label="Close">
          ✕
        </button>

        <div className="login-modal-hero" aria-hidden="true">
          <span className="login-modal-ball">⚽</span>
        </div>
        <h2 id="login-modal-title" className="login-modal-title">
          Welcome to the squad
        </h2>
        <p className="login-modal-lead">
          Log in with the member ID you were given and make the leaderboard yours.
        </p>

        <form className="login-modal-form" onSubmit={handleSubmit} noValidate>
          <label className="login-modal-field">
            <span>Member ID</span>
            <input
              ref={idInputRef}
              type="text"
              inputMode="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              placeholder="7-digit member ID"
            />
          </label>

          <label className="login-modal-field">
            <span>Password</span>
            <div className="login-modal-password">
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Your password"
              />
              <button
                type="button"
                className="login-modal-reveal"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-pressed={showPassword}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </label>

          {error ? (
            <div className="login-modal-error" role="alert">
              {error}
            </div>
          ) : null}

          <button type="submit" className="login-modal-submit" disabled={!canSubmit}>
            {submitting ? "Logging in..." : "Log in"}
          </button>
        </form>

        <p className="login-modal-footnote">
          Just browsing? Close this and carry on. The leaderboard is open to everyone.
        </p>
      </div>
    </div>
  );
};
