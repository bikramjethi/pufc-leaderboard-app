import { Select } from "../ui/index.js";
import { useEffect, useState } from "react";
import { MatchEntry } from "../match-entry";
import { signOut } from "../../services/supabase/auth";
import { useAuthRole } from "../../hooks/useAuthRole";
import { isStaffRole } from "../../utils/auth-roles.js";
import { fetchAppConfig, upsertAppConfig } from "../../services/supabase/data";
import { config, applyRemoteConfigOverride } from "../../leaderboard-config";
import { writeCachedConfig } from "../../services/remoteConfig";
import {
  isAdminViewOverrideEnabled,
  setAdminViewOverrideEnabled,
} from "../../navigation/app-tabs.js";
import { refreshPlayerProfiles } from "../../services/refreshPlayerProfiles";
import { PlayerAdminPanel } from "./PlayerAdminPanel";
import { MemberLoginsPanel } from "./MemberLoginsPanel";
import { RondoPanel } from "./RondoPanel";
import { PersonalizationPanel } from "./PersonalizationPanel";
import { RatingsAdminPanel } from "./RatingsAdminPanel";
import { RatingInsightsPanel } from "./RatingInsightsPanel";
import { TickerPanel } from "./TickerPanel";
import { MissedGamesPanel } from "./MissedGamesPanel";
import { FIELD_META, SECTION_META, ENUM_OPTIONS, formatKeyLabel, getFieldMeta } from "./config-field-meta.js";
import "./AdminsCorner.css";

const isPlainObject = (value) => value && typeof value === "object" && !Array.isArray(value);
const cloneJson = (value) => JSON.parse(JSON.stringify(value));

const mergeDeep = (target, source) => {
  if (!isPlainObject(source)) return target;
  Object.entries(source).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      target[key] = [...value];
      return;
    }
    if (isPlainObject(value)) {
      if (!isPlainObject(target[key])) target[key] = {};
      mergeDeep(target[key], value);
      return;
    }
    target[key] = value;
  });
  return target;
};


export const AdminsCorner = () => {
  const { session, role, status } = useAuthRole();
  const hasStaffAccess = status === "ready" && isStaffRole(role);
  const [activeTab, setActiveTab] = useState("match-entry");
  const [authError, setAuthError] = useState("");
  const [backfillYear, setBackfillYear] = useState("2026");
  const [backfillRunning, setBackfillRunning] = useState(false);
  const [backfillMessage, setBackfillMessage] = useState("");
  const [adminViewOverride, setAdminViewOverride] = useState(() =>
    isAdminViewOverrideEnabled()
  );

  const handleSignOut = async () => {
    try {
      setAdminViewOverride(false);
      setAdminViewOverrideEnabled(false);
      await signOut();
      setAuthError("");
    } catch (e) {
      setAuthError(e?.message || "Failed to sign out");
    }
  };

  const toggleAdminViewOverride = (enabled) => {
    setAdminViewOverride(Boolean(enabled));
    setAdminViewOverrideEnabled(Boolean(enabled));
  };

  const runBackfill = async () => {
    setBackfillRunning(true);
    setBackfillMessage("");
    try {
      const response = await fetch("http://localhost:3001/api/backfill-from-supabase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ season: Number(backfillYear) }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || "Backfill failed.");
      }
      const files = Array.isArray(data.filesUpdated) ? data.filesUpdated.join(", ") : "";
      setBackfillMessage(`Backfill completed for ${backfillYear}. Updated: ${files}`);
      await refreshPlayerProfiles();
    } catch (e) {
      setBackfillMessage(
        e?.message ||
          "Backfill failed. Ensure local server is running with Supabase service credentials."
      );
    } finally {
      setBackfillRunning(false);
    }
  };

  if (status === "loading") {
    return (
      <div className="attendance admins-corner">
        <div className="attendance-no-data admin-auth-shell">
          <div className="admin-auth-card">
            <h3>Admins Corner</h3>
            <p>Checking access...</p>
          </div>
        </div>
      </div>
    );
  }

  // Logging in happens in the app-wide login modal; without a session there is nothing to show
  // here (the app also moves signed-out visitors off this tab).
  if (!session) return null;

  // Fail closed: a missing role, or a role lookup that failed, never reaches the admin tools.
  if (!hasStaffAccess) {
    return (
      <div className="attendance admins-corner">
        <div className="attendance-no-data admin-auth-shell">
          <div className="admin-auth-card">
            <h3>Admins Corner</h3>
            {status === "error" ? (
              <p>Could not verify your access. Try again later.</p>
            ) : (
              <p>Your account does not have access to the admin tools.</p>
            )}
            {authError ? <div className="error-message">{authError}</div> : null}
            <button className="btn btn-secondary admin-auth-submit" onClick={handleSignOut}>
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="attendance">
      <div className="sub-tab-nav">
        <div className="stats-view-tabs">
          <button
            className={`stats-view-tab ${activeTab === "match-entry" ? "active" : ""}`}
            onClick={() => setActiveTab("match-entry")}
          >
            📝 Match Entry
          </button>
          <button
            className={`stats-view-tab ${activeTab === "add-player" ? "active" : ""}`}
            onClick={() => setActiveTab("add-player")}
          >
            ➕ Add Player
          </button>
          <button
            className={`stats-view-tab ${activeTab === "app-config" ? "active" : ""}`}
            onClick={() => setActiveTab("app-config")}
          >
            ⚙️ Config
          </button>
          <button
            className={`stats-view-tab ${activeTab === "backfill" ? "active" : ""}`}
            onClick={() => setActiveTab("backfill")}
          >
            🔁 Backfill
          </button>
          <button
            className={`stats-view-tab ${activeTab === "rondo" ? "active" : ""}`}
            onClick={() => setActiveTab("rondo")}
          >
            🤖 Rondo
          </button>
          <button
            className={`stats-view-tab ${activeTab === "personalization" ? "active" : ""}`}
            onClick={() => setActiveTab("personalization")}
          >
            ✨ Personalization
          </button>
          <button
            className={`stats-view-tab ${activeTab === "fifa-ratings" ? "active" : ""}`}
            onClick={() => setActiveTab("fifa-ratings")}
          >
            🎴 FIFA ratings
          </button>
          <button
            className={`stats-view-tab ${activeTab === "missed-games" ? "active" : ""}`}
            onClick={() => setActiveTab("missed-games")}
          >
            🚫 Missed games
          </button>
          {role === "admin" && (
            <button
              className={`stats-view-tab ${activeTab === "rating-insights" ? "active" : ""}`}
              onClick={() => setActiveTab("rating-insights")}
            >
              📊 Rating Insights
            </button>
          )}
          {role === "admin" && (
            <button
              className={`stats-view-tab ${activeTab === "ticker" ? "active" : ""}`}
              onClick={() => setActiveTab("ticker")}
            >
              📰 Ticker
            </button>
          )}
          {role === "admin" && (
            <button
              className={`stats-view-tab ${activeTab === "member-logins" ? "active" : ""}`}
              onClick={() => setActiveTab("member-logins")}
            >
              🔑 Member logins
            </button>
          )}
        </div>
        <div className="attendance-year-selector">
          <label className="player-admin-tracked" title="Show all app tabs regardless of config visibility flags">
            <input
              type="checkbox"
              checked={adminViewOverride}
              onChange={(e) => toggleAdminViewOverride(e.target.checked)}
            />
            Admin view (show all tabs)
          </label>
          <label>{session.user?.email}</label>
          <button className="btn btn-secondary" onClick={handleSignOut}>
            Sign out
          </button>
        </div>
      </div>

      {authError ? <div className="error-message">{authError}</div> : null}
      {activeTab === "match-entry" ? (
        <MatchEntry />
      ) : activeTab === "add-player" ? (
        <PlayerAdminPanel />
      ) : activeTab === "app-config" ? (
        <ConfigAdminPanel />
      ) : activeTab === "rondo" ? (
        <RondoPanel />
      ) : activeTab === "personalization" ? (
        <PersonalizationPanel />
      ) : activeTab === "fifa-ratings" ? (
        <RatingsAdminPanel />
      ) : activeTab === "missed-games" ? (
        <MissedGamesPanel />
      ) : activeTab === "rating-insights" && role === "admin" ? (
        <RatingInsightsPanel />
      ) : activeTab === "ticker" && role === "admin" ? (
        <TickerPanel />
      ) : activeTab === "member-logins" && role === "admin" ? (
        <MemberLoginsPanel />
      ) : (
        <div className="player-admin-panel">
          <h3>Backfill JSON from Supabase</h3>
          <p className="player-admin-help">
            One-click backfill. 2024/2025 updates weekly attendance JSON only. 2026+ updates weekly,
            attendance leaderboard, stats leaderboard, and player profiles JSON.
          </p>
          <div className="player-admin-add-row">
            <Select value={backfillYear} onChange={(e) => setBackfillYear(e.target.value)}>
              {["2024", "2025", "2026", "2027", "2028", "2029", "2030"].map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </Select>
            <button className="btn btn-primary" onClick={runBackfill} disabled={backfillRunning}>
              {backfillRunning ? "Running..." : "Backfill"}
            </button>
          </div>
          {backfillMessage ? <div className="info-message">{backfillMessage}</div> : null}
          <p className="player-admin-help">
            Start local server with: <code>node --env-file=.env scripts/save-match-server.js</code>
          </p>
        </div>
      )}
    </div>
  );
};

const ConfigAdminPanel = () => {
  const [draftConfig, setDraftConfig] = useState(() => cloneJson(config));
  const [configLoading, setConfigLoading] = useState(false);
  const [configMessage, setConfigMessage] = useState("");

  useEffect(() => {
    setConfigLoading(true);
    setConfigMessage("");
    fetchAppConfig("leaderboard")
      .then((value) => {
        const base = cloneJson(config);
        setDraftConfig(mergeDeep(base, value || {}));
      })
      .catch((e) => setConfigMessage(e?.message || "Failed to load remote config."))
      .finally(() => setConfigLoading(false));
  }, []);

  const handleSave = async () => {
    setConfigMessage("");
    setConfigLoading(true);
    try {
      await upsertAppConfig({ key: "leaderboard", value: draftConfig });
      applyRemoteConfigOverride(draftConfig);
      writeCachedConfig(draftConfig);
      setConfigMessage("Saved. Reload the app so all tabs pick up tracking override changes.");
    } catch (e) {
      setConfigMessage(e?.message || "Failed to save config.");
    } finally {
      setConfigLoading(false);
    }
  };

  return (
    <div className="player-admin-panel">
      <h3>Leaderboard Config (Remote Override)</h3>
      <p className="player-admin-help">
        Toggle settings by section. This saves a full remote config document.
      </p>
      {configMessage ? <div className="info-message">{configMessage}</div> : null}
      <div className="config-sections">
        <ConfigFieldsEditor value={draftConfig} onChange={setDraftConfig} path={[]} />
      </div>
      <div className="player-admin-actions">
        <button className="btn btn-primary" onClick={handleSave} disabled={configLoading}>
          {configLoading ? "Saving..." : "Save Config"}
        </button>
      </div>
    </div>
  );
};

const setValueAtPath = (obj, path, nextValue) => {
  const out = cloneJson(obj);
  let ref = out;
  for (let i = 0; i < path.length - 1; i += 1) {
    ref = ref[path[i]];
  }
  ref[path[path.length - 1]] = nextValue;
  return out;
};

const ConfigFieldsEditor = ({ value, onChange, path }) => {
  if (!isPlainObject(value)) return null;
  return (
    <>
      {Object.entries(value).map(([key, current]) => {
        const currentPath = [...path, key];
        const id = currentPath.join(".");
        const sectionMeta = SECTION_META[id];
        const fieldMeta = getFieldMeta(path, key);
        if (isPlainObject(current)) {
          return (
            <div key={id} className="config-section-card">
              <h4>{sectionMeta?.label || formatKeyLabel(key)}</h4>
              <p className="config-key-hint">Key: <code>{id}</code></p>
              {sectionMeta?.description ? (
                <p className="config-desc">{sectionMeta.description}</p>
              ) : null}
              <ConfigFieldsEditor
                value={current}
                onChange={onChange}
                path={currentPath}
              />
            </div>
          );
        }
        if (typeof current === "boolean") {
          return (
            <label key={id} className="config-field-row" title={fieldMeta.description || undefined}>
              <span>
                <strong>{fieldMeta.label}</strong>
                <small className="config-key-hint-inline">{id}</small>
                {fieldMeta.description ? <small className="config-desc-inline">{fieldMeta.description}</small> : null}
              </span>
              <span className="switch">
                <input
                  type="checkbox"
                  checked={current}
                  onChange={(e) =>
                    onChange((prev) => setValueAtPath(prev, currentPath, e.target.checked))
                  }
                />
                <span className="slider" />
              </span>
            </label>
          );
        }
        if (typeof current === "number") {
          return (
            <label key={id} className="config-field-row" title={fieldMeta.description || undefined}>
              <span>
                <strong>{fieldMeta.label}</strong>
                <small className="config-key-hint-inline">{id}</small>
              </span>
              <input
                type="number"
                value={current}
                onChange={(e) =>
                  onChange((prev) => setValueAtPath(prev, currentPath, Number(e.target.value)))
                }
              />
            </label>
          );
        }
        const enumOptions = ENUM_OPTIONS[id];
        if (Array.isArray(enumOptions)) {
          return (
            <label key={id} className="config-field-row" title={fieldMeta.description || undefined}>
              <span>
                <strong>{fieldMeta.label}</strong>
                <small className="config-key-hint-inline">{id}</small>
              </span>
              <Select
                value={String(current ?? "")}
                onChange={(e) =>
                  onChange((prev) => setValueAtPath(prev, currentPath, e.target.value))
                }
              >
                {enumOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>
            </label>
          );
        }
        if (Array.isArray(current)) {
          return (
            <label key={id} className="config-field-row" title={fieldMeta.description || undefined}>
              <span>
                <strong>{fieldMeta.label}</strong>
                <small className="config-key-hint-inline">{id}</small>
              </span>
              <input
                type="text"
                value={current.join(", ")}
                onChange={(e) =>
                  onChange((prev) =>
                    setValueAtPath(
                      prev,
                      currentPath,
                      e.target.value
                        .split(",")
                        .map((v) => v.trim())
                        .filter(Boolean)
                    )
                  )
                }
              />
            </label>
          );
        }
        return (
          <label key={id} className="config-field-row" title={fieldMeta.description || undefined}>
            <span>
              <strong>{fieldMeta.label}</strong>
              <small className="config-key-hint-inline">{id}</small>
            </span>
            <input
              type="text"
              value={String(current ?? "")}
              onChange={(e) =>
                onChange((prev) => setValueAtPath(prev, currentPath, e.target.value))
              }
            />
          </label>
        );
      })}
    </>
  );
};

