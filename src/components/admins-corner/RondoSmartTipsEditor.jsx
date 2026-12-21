import { useEffect, useState } from "react";
import { fetchRondoSettings, saveRondoSmartTips } from "../../services/supabase/data";
import { RONDO_MESSAGE_MAX } from "../../utils/rondo.js";
import { SMART_TIPS, SMART_TIP_KEYS, validateSmartTipText } from "../../utils/rondo-context.js";

const EMPTY = Object.fromEntries(SMART_TIP_KEYS.map((key) => [key, { text: "", enabled: true }]));

const fromSettings = (smartTips) =>
  Object.fromEntries(SMART_TIP_KEYS.map((key) => [key, { text: smartTips?.[key]?.text ?? "", enabled: smartTips?.[key]?.enabled !== false }]));

/**
 * The tips that depend on who is looking and which page they are on (birthday wish, empty-profile
 * nudge, catch-up nudge). Each has its wording and an on/off switch; empty wording means built-in.
 */
export const SmartTipsEditor = () => {
  const [saved, setSaved] = useState(EMPTY);
  const [values, setValues] = useState(EMPTY);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ kind: "", text: "" });

  useEffect(() => {
    let cancelled = false;
    fetchRondoSettings()
      .then(({ smartTips }) => {
        if (cancelled) return;
        setSaved(fromSettings(smartTips));
        setValues(fromSettings(smartTips));
        setLoaded(true);
      })
      .catch((e) => {
        if (!cancelled) setMessage({ kind: "error", text: e?.message || "Could not load the smart tips." });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async (next) => {
    const problem = SMART_TIP_KEYS.map((key) => validateSmartTipText(next[key].text)).find(Boolean);
    if (problem) return setMessage({ kind: "error", text: problem });
    setBusy(true);
    setMessage({ kind: "", text: "" });
    try {
      await saveRondoSmartTips(next);
      const clean = Object.fromEntries(SMART_TIP_KEYS.map((key) => [key, { text: next[key].text.trim(), enabled: next[key].enabled }]));
      setSaved(clean);
      setValues(clean);
      setMessage({ kind: "info", text: "Saved. Changes show on the next page load." });
    } catch (e) {
      setMessage({ kind: "error", text: e?.message || "Could not save the smart tips." });
    } finally {
      setBusy(false);
    }
    return undefined;
  };

  const change = (key, patch) => setValues((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }));
  const dirty = SMART_TIP_KEYS.some((key) => values[key].text.trim() !== saved[key].text || values[key].enabled !== saved[key].enabled);
  const atBuiltIn = SMART_TIP_KEYS.every((key) => !saved[key].text && saved[key].enabled);

  return (
    <div className="player-admin-add-row" style={{ flexDirection: "column", alignItems: "stretch" }}>
      <strong>🎯 Personal tips</strong>
      <p className="player-admin-help">
        Tips only a signed-in member sees, based on who they are and which page they are on. Each shows once per
        visit. Leave the text empty to use the built-in wording.
      </p>
      {SMART_TIP_KEYS.map((key) => (
        <div key={key} style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
          <label className="player-admin-help">
            <input
              type="checkbox"
              checked={values[key].enabled}
              disabled={!loaded}
              onChange={(e) => change(key, { enabled: e.target.checked })}
            />{" "}
            <strong>{SMART_TIPS[key].title}</strong> <small>{SMART_TIPS[key].help}</small>
          </label>
          <textarea
            rows={2}
            value={values[key].text}
            maxLength={RONDO_MESSAGE_MAX}
            placeholder={SMART_TIPS[key].text}
            disabled={!loaded}
            onChange={(e) => change(key, { text: e.target.value })}
            aria-label={SMART_TIPS[key].title}
          />
        </div>
      ))}
      <div className="player-admin-toolbar">
        <button className="btn btn-primary" onClick={() => save(values)} disabled={busy || !loaded || !dirty}>
          {busy ? "Saving..." : "Save personal tips"}
        </button>
        <button className="btn btn-secondary" onClick={() => save(EMPTY)} disabled={busy || !loaded || atBuiltIn}>
          Reset to built-in
        </button>
      </div>
      {message.text ? <div className={message.kind === "error" ? "error-message" : "info-message"}>{message.text}</div> : null}
    </div>
  );
};
