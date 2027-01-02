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
import { PlayerAdminPanel } from "./PlayerAdminPanel";
import { MemberLoginsPanel } from "./MemberLoginsPanel";
import { RondoPanel } from "./RondoPanel";
import { PersonalizationPanel } from "./PersonalizationPanel";
import { RatingsAdminPanel } from "./RatingsAdminPanel";
import { RatingInsightsPanel } from "./RatingInsightsPanel";
import { TickerPanel } from "./TickerPanel";
import { BirthdayPanel } from "./BirthdayPanel";
import { BackfillPanel } from "./BackfillPanel";
import { BallonDorPanel } from "./ballon-dor/BallonDorPanel";
import { YearlyAwardsPanel } from "./yearly-awards/YearlyAwardsPanel";
import { SeasonControlPanel } from "./season-control/SeasonControlPanel";
import { AdminNav } from "./AdminNav";
import { resolveSectionId, sectionsForRole } from "./admin-sections.js";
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

  const sections = sectionsForRole(role);
  const currentId = resolveSectionId(activeTab, sections);

  const renderPanel = (id) => {
    switch (id) {
      case "add-player":
        return <PlayerAdminPanel />;
      case "app-config":
        return <ConfigAdminPanel />;
      case "rondo":
        return <RondoPanel />;
      case "personalization":
        return <PersonalizationPanel />;
      case "fifa-ratings":
        return <RatingsAdminPanel />;
      case "missed-games":
        return <MissedGamesPanel />;
      case "rating-insights":
        return <RatingInsightsPanel />;
      case "ticker":
        return <TickerPanel />;
      case "birthdays":
        return <BirthdayPanel />;
      case "member-logins":
        return <MemberLoginsPanel />;
      case "backfill":
        return <BackfillPanel />;
      case "ballon-dor":
        return <BallonDorPanel />;
      case "yearly-awards":
        return <YearlyAwardsPanel />;
      case "season-control":
        return <SeasonControlPanel />;
      default:
        return <MatchEntry />;
    }
  };

  return (
    <div className="attendance admins-corner">
      <div className="admin-account-bar">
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

      {authError ? <div className="error-message">{authError}</div> : null}
      <div className="admin-layout">
        <AdminNav sections={sections} activeId={currentId} onSelect={setActiveTab} />
        <div className="admin-layout__panel">{renderPanel(currentId)}</div>
      </div>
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

