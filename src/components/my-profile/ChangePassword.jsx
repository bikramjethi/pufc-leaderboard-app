import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { changeMyPassword } from "../../services/supabase/auth";
import { MIN_PASSWORD_LENGTH, validatePasswordChange } from "../../utils/password-change.js";

const EMPTY = { current: "", next: "", confirm: "" };

/** The form inside the dialog. `onClose` is called by Cancel, Close, Esc and a click outside (never while saving). */
const ChangePasswordDialog = ({ onClose }) => {
  const [form, setForm] = useState(EMPTY);
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const firstField = useRef(null);

  useEffect(() => {
    firstField.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, saving]);

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    const problem = validatePasswordChange(form);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError("");
    try {
      await changeMyPassword({ currentPassword: form.current, newPassword: form.next });
      setForm(EMPTY);
      setDone(true);
    } catch (e) {
      setError(e?.message || "Could not change your password.");
    } finally {
      setSaving(false);
    }
  };

  const field = (key, label, autoComplete, ref) => (
    <label className="my-profile__field">
      <span>{label}</span>
      <input
        ref={ref}
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        value={form[key]}
        disabled={saving}
        onChange={(e) => setField(key, e.target.value)}
      />
    </label>
  );

  return createPortal(
    <div
      className="my-profile__modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <div className="my-profile__modal" role="dialog" aria-modal="true" aria-labelledby="change-password-title">
        <h3 id="change-password-title">🔑 Change password</h3>
        {done ? (
          <>
            <p className="my-profile__saved">Password changed ✓</p>
            <p className="my-profile__hint">You stay logged in on this device.</p>
            <div className="my-profile__actions">
              <button type="button" className="btn btn-primary" onClick={onClose}>
                Close
              </button>
            </div>
          </>
        ) : (
          <form className="my-profile__modal-form" onSubmit={handleSubmit}>
            <p className="my-profile__hint">At least {MIN_PASSWORD_LENGTH} characters. You stay logged in on this device.</p>
            {field("current", "Current password", "current-password", firstField)}
            {field("next", "New password", "new-password")}
            {field("confirm", "Repeat the new password", "new-password")}
            <label className="my-profile__hint">
              <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show passwords
            </label>
            {error ? <div className="error-message">{error}</div> : null}
            <div className="my-profile__actions">
              <button type="submit" className="btn btn-primary" disabled={saving || !form.current || !form.next || !form.confirm}>
                {saving ? "Changing..." : "Change password"}
              </button>
              <button type="button" className="my-profile__pw-cancel" onClick={onClose} disabled={saving}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
};

/** A "Change password" button that opens a dialog with the current-password and two new-password fields. */
export const ChangePassword = () => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="my-profile__pw-open" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <span aria-hidden="true">🔑</span> Change password
      </button>
      {open ? <ChangePasswordDialog onClose={() => setOpen(false)} /> : null}
    </>
  );
};
