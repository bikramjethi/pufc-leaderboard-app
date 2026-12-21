import { useEffect, useState } from "react";
import { fetchRondoSettings, saveRondoGreeting, saveRondoLabels, saveRondoThemeTip, saveRondoTiming } from "../../services/supabase/data";
import {
  DEFAULT_RONDO_GREETING,
  DEFAULT_RONDO_LABELS,
  DEFAULT_THEME_TIP,
  RONDO_GREETING_MAX,
  RONDO_LABEL_MAX,
  RONDO_MESSAGE_MAX,
  RONDO_TIMING_SETTINGS,
  validateGreeting,
  validateLabels,
  validateThemeTip,
  validateTimingSeconds,
} from "../../utils/rondo.js";

// The settings boxes in Admins Corner > Rondo. They all live in one app_config row ("rondo"), so
// saving one leaves the others alone.

/** Rondo's first words each visit. Empty and saved means "use the built-in hello". */
export const GreetingEditor = () => {
  const [saved, setSaved] = useState("");
  const [text, setText] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ kind: "", text: "" });

  useEffect(() => {
    let cancelled = false;
    fetchRondoSettings()
      .then(({ greeting }) => {
        if (cancelled) return;
        setSaved(greeting ?? "");
        setText(greeting ?? "");
        setLoaded(true);
      })
      .catch((e) => {
        if (!cancelled) setMessage({ kind: "error", text: e?.message || "Could not load the hello." });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async (next) => {
    const problem = validateGreeting(next);
    if (problem) return setMessage({ kind: "error", text: problem });
    setBusy(true);
    setMessage({ kind: "", text: "" });
    try {
      await saveRondoGreeting(next);
      setSaved(next.trim());
      setText(next.trim());
      setMessage({ kind: "info", text: next.trim() ? "Saved." : "Reset to the built-in hello." });
    } catch (e) {
      setMessage({ kind: "error", text: e?.message || "Could not save the hello." });
    } finally {
      setBusy(false);
    }
    return undefined;
  };

  return (
    <div className="player-admin-add-row" style={{ flexDirection: "column", alignItems: "stretch" }}>
      <strong>👋 First hello</strong>
      <p className="player-admin-help">
        What Rondo says first on each visit. <code>{"{name}"}</code> becomes the member's first name
        ("mate" for a visitor). Leave it empty and save to go back to the built-in hello.
      </p>
      <textarea
        rows={3}
        value={text}
        maxLength={RONDO_GREETING_MAX}
        placeholder={DEFAULT_RONDO_GREETING}
        disabled={!loaded}
        onChange={(e) => setText(e.target.value)}
        aria-label="Rondo's first hello"
      />
      <div className="player-admin-toolbar">
        <button className="btn btn-primary" onClick={() => save(text)} disabled={busy || !loaded || text.trim() === saved}>
          {busy ? "Saving..." : "Save hello"}
        </button>
        <button className="btn btn-secondary" onClick={() => save("")} disabled={busy || !loaded || !saved}>
          Reset to built-in
        </button>
        <span className="player-admin-help">{text.length}/{RONDO_GREETING_MAX}</span>
      </div>
      {message.text ? <div className={message.kind === "error" ? "error-message" : "info-message"}>{message.text}</div> : null}
    </div>
  );
};

const TIMING_KEYS = Object.keys(RONDO_TIMING_SETTINGS);
const toStrings = (numbers) => Object.fromEntries(TIMING_KEYS.map((k) => [k, String(numbers[k])]));
const BUILT_IN_TIMING = Object.fromEntries(TIMING_KEYS.map((k) => [k, RONDO_TIMING_SETTINGS[k].fallback]));

/** The three waits (first hello, between tips, how long a bubble stays), saved together. */
export const TimingEditor = () => {
  const [saved, setSaved] = useState(BUILT_IN_TIMING);
  const [values, setValues] = useState(() => toStrings(BUILT_IN_TIMING));
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ kind: "", text: "" });

  useEffect(() => {
    let cancelled = false;
    fetchRondoSettings()
      .then((settings) => {
        if (cancelled) return;
        const current = Object.fromEntries(TIMING_KEYS.map((k) => [k, settings[k] ?? BUILT_IN_TIMING[k]]));
        setSaved(current);
        setValues(toStrings(current));
        setLoaded(true);
      })
      .catch((e) => {
        if (!cancelled) setMessage({ kind: "error", text: e?.message || "Could not load the timing." });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async (raw) => {
    const problem = TIMING_KEYS.map((k) => validateTimingSeconds(k, raw[k])).find(Boolean);
    if (problem) return setMessage({ kind: "error", text: problem });
    setBusy(true);
    setMessage({ kind: "", text: "" });
    try {
      await saveRondoTiming(raw);
      const current = Object.fromEntries(TIMING_KEYS.map((k) => [k, Number(raw[k])]));
      setSaved(current);
      setValues(toStrings(current));
      setMessage({ kind: "info", text: "Saved. Changes show on the next page load." });
    } catch (e) {
      setMessage({ kind: "error", text: e?.message || "Could not save the timing." });
    } finally {
      setBusy(false);
    }
    return undefined;
  };

  const dirty = TIMING_KEYS.some((k) => values[k] !== String(saved[k]));
  const atBuiltIn = TIMING_KEYS.every((k) => saved[k] === BUILT_IN_TIMING[k]);

  return (
    <div className="player-admin-add-row" style={{ flexDirection: "column", alignItems: "stretch" }}>
      <strong>⏱️ Timing</strong>
      <p className="player-admin-help">
        Whole seconds. The time between tips counts from when a bubble closes, so the real gap is the
        bubble time plus this.
      </p>
      {TIMING_KEYS.map((key) => {
        const { label, min, max, fallback } = RONDO_TIMING_SETTINGS[key];
        return (
          <label key={key} className="player-admin-help">
            {label} ({min} to {max}, built-in {fallback}){" "}
            <input
              type="number"
              min={min}
              max={max}
              step={1}
              value={values[key]}
              disabled={!loaded}
              onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.value }))}
              aria-label={label}
              style={{ width: "6rem" }}
            />{" "}
            seconds
          </label>
        );
      })}
      <div className="player-admin-toolbar">
        <button className="btn btn-primary" onClick={() => save(values)} disabled={busy || !loaded || !dirty}>
          {busy ? "Saving..." : "Save timing"}
        </button>
        <button className="btn btn-secondary" onClick={() => save(toStrings(BUILT_IN_TIMING))} disabled={busy || !loaded || atBuiltIn}>
          Reset to built-in
        </button>
      </div>
      {message.text ? <div className={message.kind === "error" ? "error-message" : "info-message"}>{message.text}</div> : null}
    </div>
  );
};

/** The light/dark mode tip: not a page link, tapping it flips the theme, so it lives here and not in the table. */
export const ThemeTipEditor = () => {
  const [saved, setSaved] = useState({ text: "", enabled: true });
  const [text, setText] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ kind: "", text: "" });

  useEffect(() => {
    let cancelled = false;
    fetchRondoSettings()
      .then(({ themeTip, themeTipEnabled }) => {
        if (cancelled) return;
        setSaved({ text: themeTip ?? "", enabled: themeTipEnabled });
        setText(themeTip ?? "");
        setEnabled(themeTipEnabled);
        setLoaded(true);
      })
      .catch((e) => {
        if (!cancelled) setMessage({ kind: "error", text: e?.message || "Could not load the theme tip." });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async (next) => {
    const problem = validateThemeTip(next.text);
    if (problem) return setMessage({ kind: "error", text: problem });
    setBusy(true);
    setMessage({ kind: "", text: "" });
    try {
      await saveRondoThemeTip(next);
      const clean = { text: next.text.trim(), enabled: next.enabled };
      setSaved(clean);
      setText(clean.text);
      setMessage({ kind: "info", text: "Saved." });
    } catch (e) {
      setMessage({ kind: "error", text: e?.message || "Could not save the theme tip." });
    } finally {
      setBusy(false);
    }
    return undefined;
  };

  const dirty = text.trim() !== saved.text || enabled !== saved.enabled;

  return (
    <div className="player-admin-add-row" style={{ flexDirection: "column", alignItems: "stretch" }}>
      <strong>🌗 Light and dark mode tip</strong>
      <p className="player-admin-help">
        Rondo mixes this tip in with the others. Tapping it switches between light and dark mode, so there is no page
        to pick. <code>{"{name}"}</code> becomes the member's first name. Leave it empty and save to use the built-in
        text.
      </p>
      <label className="player-admin-help">
        <input type="checkbox" checked={enabled} disabled={!loaded} onChange={(e) => setEnabled(e.target.checked)} /> Show
        this tip
      </label>
      <textarea
        rows={2}
        value={text}
        maxLength={RONDO_MESSAGE_MAX}
        placeholder={DEFAULT_THEME_TIP}
        disabled={!loaded}
        onChange={(e) => setText(e.target.value)}
        aria-label="Light and dark mode tip"
      />
      <div className="player-admin-toolbar">
        <button className="btn btn-primary" onClick={() => save({ text, enabled })} disabled={busy || !loaded || !dirty}>
          {busy ? "Saving..." : "Save tip"}
        </button>
        <button
          className="btn btn-secondary"
          onClick={() => save({ text: "", enabled: true })}
          disabled={busy || !loaded || (!saved.text && saved.enabled)}
        >
          Reset to built-in
        </button>
        <span className="player-admin-help">{text.length}/{RONDO_MESSAGE_MAX}</span>
      </div>
      {message.text ? <div className={message.kind === "error" ? "error-message" : "info-message"}>{message.text}</div> : null}
    </div>
  );
};

const LABEL_FIELDS = [
  { key: "hide", title: "Hide button", help: "in the bubble, hides Rondo" },
  { key: "roam", title: "Roam button", help: "in the bubble after Rondo was dragged somewhere" },
  { key: "bringBack", title: "Bring-back button", help: "the small button that appears once Rondo is hidden" },
];

/** The small button texts. Empty and saved means the built-in text. */
export const LabelsEditor = () => {
  const [saved, setSaved] = useState({ hide: "", roam: "", bringBack: "" });
  const [values, setValues] = useState({ hide: "", roam: "", bringBack: "" });
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ kind: "", text: "" });

  useEffect(() => {
    let cancelled = false;
    fetchRondoSettings()
      .then(({ labels }) => {
        if (cancelled) return;
        setSaved(labels);
        setValues(labels);
        setLoaded(true);
      })
      .catch((e) => {
        if (!cancelled) setMessage({ kind: "error", text: e?.message || "Could not load the button texts." });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async (next) => {
    const problem = validateLabels(next);
    if (problem) return setMessage({ kind: "error", text: problem });
    setBusy(true);
    setMessage({ kind: "", text: "" });
    try {
      await saveRondoLabels(next);
      const clean = Object.fromEntries(LABEL_FIELDS.map(({ key }) => [key, String(next[key] ?? "").trim()]));
      setSaved(clean);
      setValues(clean);
      setMessage({ kind: "info", text: "Saved. Changes show on the next page load." });
    } catch (e) {
      setMessage({ kind: "error", text: e?.message || "Could not save the button texts." });
    } finally {
      setBusy(false);
    }
    return undefined;
  };

  const dirty = LABEL_FIELDS.some(({ key }) => values[key].trim() !== saved[key]);
  const anySaved = LABEL_FIELDS.some(({ key }) => saved[key]);

  return (
    <div className="player-admin-add-row" style={{ flexDirection: "column", alignItems: "stretch" }}>
      <strong>🔘 Button texts</strong>
      <p className="player-admin-help">Up to {RONDO_LABEL_MAX} characters. Leave one empty to use the built-in text.</p>
      {LABEL_FIELDS.map(({ key, title, help }) => (
        <label key={key} className="player-admin-help">
          {title} <small>({help})</small>
          <input
            type="text"
            value={values[key]}
            maxLength={RONDO_LABEL_MAX}
            placeholder={DEFAULT_RONDO_LABELS[key]}
            disabled={!loaded}
            onChange={(e) => setValues((prev) => ({ ...prev, [key]: e.target.value }))}
            aria-label={title}
          />
        </label>
      ))}
      <div className="player-admin-toolbar">
        <button className="btn btn-primary" onClick={() => save(values)} disabled={busy || !loaded || !dirty}>
          {busy ? "Saving..." : "Save texts"}
        </button>
        <button
          className="btn btn-secondary"
          onClick={() => save({ hide: "", roam: "", bringBack: "" })}
          disabled={busy || !loaded || !anySaved}
        >
          Reset to built-in
        </button>
      </div>
      {message.text ? <div className={message.kind === "error" ? "error-message" : "info-message"}>{message.text}</div> : null}
    </div>
  );
};
