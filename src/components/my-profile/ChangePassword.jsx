import { useState } from "react";
import { changeMyPassword } from "../../services/supabase/auth";
import { MIN_PASSWORD_LENGTH, validatePasswordChange } from "../../utils/password-change.js";

const EMPTY = { current: "", next: "", confirm: "" };

/** Lets a signed-in member change their own password (asks for the current one first). */
export const ChangePassword = () => {
  const [form, setForm] = useState(EMPTY);
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setDone(false);
  };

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

  const type = show ? "text" : "password";
  const field = (key, label, autoComplete) => (
    <label className="my-profile__field">
      <span>{label}</span>
      <input
        type={type}
        autoComplete={autoComplete}
        value={form[key]}
        disabled={saving}
        onChange={(e) => setField(key, e.target.value)}
      />
    </label>
  );

  return (
    <form className="my-profile__private" onSubmit={handleSubmit}>
      <h3>🔑 Change password</h3>
      <p className="my-profile__hint">At least {MIN_PASSWORD_LENGTH} characters. You stay logged in on this device.</p>
      {field("current", "Current password", "current-password")}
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
        {done ? <span className="my-profile__saved">Password changed ✓</span> : null}
      </div>
    </form>
  );
};
