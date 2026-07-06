import { useMemo, useState } from "react";
import annualAwardsSeed from "../../data/annual-awards-data.json";
import { getPlayerImage } from "../../utils/playerImages";
import "./AnnualAwards.css";

const normalizeWinners = (winners) =>
  (Array.isArray(winners) ? winners : []).map((winner) => ({
    playerName: String(winner?.playerName || "").trim(),
    playerPhoto: String(winner?.playerPhoto || "").trim(),
    matchesPlayed: Number(winner?.matchesPlayed || 0),
    goalsScored: Number(winner?.goalsScored || 0),
    role: String(winner?.role || "").trim(),
  }));

const normalizeYears = (records) =>
  (Array.isArray(records) ? records : [])
    .map((record) => ({
      year: Number(record?.year || 0),
      goldenBootWinners: normalizeWinners(record?.goldenBootWinners),
      ballonDorWinners: normalizeWinners(record?.ballonDorWinners),
    }))
    .filter((record) => Number.isFinite(record.year) && record.year > 0)
    .sort((a, b) => b.year - a.year);

const getBackgroundImage = (winner) => {
  if (winner.playerPhoto) return winner.playerPhoto;
  return getPlayerImage(winner.playerName);
};

const renderGoldenBootCard = (winner, index) => {
  const rank = index + 1;
  return (
    <article
      key={`${winner.playerName}-${rank}`}
      className={`golden-boot-card rank-${rank}`}
      style={{ backgroundImage: `url(${getBackgroundImage(winner)})` }}
    >
      <div className="golden-boot-overlay" />
      <div className="golden-boot-card-content">
        <div className="golden-boot-rank">
          <span>{rank === 1 ? "🥇" : rank === 2 ? "🥈" : "🥉"}</span>
          <strong>#{rank}</strong>
        </div>
        <h4 className="golden-boot-player">{winner.playerName || "TBD"}</h4>
        <div className="golden-boot-metrics">
          <span>{winner.matchesPlayed} MP</span>
          <span>{winner.goalsScored} Goals</span>
        </div>
        <p className="golden-boot-role">{winner.role || "Role not added yet."}</p>
      </div>
    </article>
  );
};

export const AnnualAwards = () => {
  const [activeSubtab, setActiveSubtab] = useState("golden-boot");
  const records = useMemo(() => normalizeYears(annualAwardsSeed), []);

  if (!records.length) {
    return (
      <div className="annual-awards">
        <div className="attendance-no-data">No annual awards data available yet.</div>
      </div>
    );
  }

  return (
    <section className="annual-awards">
      <div className="annual-awards-head">
        <div className="annual-awards-title-wrap">
          <h2>Annual Awards</h2>
          <p>Yearly winners, latest season on top.</p>
        </div>
      </div>

      <div className="stats-view-tabs annual-awards-subtabs">
        <button
          className={`stats-view-tab ${activeSubtab === "golden-boot" ? "active" : ""}`}
          onClick={() => setActiveSubtab("golden-boot")}
        >
          Golden Boot Race
        </button>
        <button
          className={`stats-view-tab ${activeSubtab === "ballon-dor" ? "active" : ""}`}
          onClick={() => setActiveSubtab("ballon-dor")}
        >
          Ballon d'Or Winners
        </button>
      </div>

      {activeSubtab === "golden-boot" ? (
        <div className="annual-awards-body">
          {records.map((record) => (
            <section className="golden-boot-year-section" key={record.year}>
              <h3 className="golden-boot-year-heading">{record.year} Golden Boot</h3>
              <div className="golden-boot-grid">
                {record.goldenBootWinners.slice(0, 3).map((winner, index) => renderGoldenBootCard(winner, index))}
              </div>
            </section>
          ))}
        </div>
      ) : null}

      {activeSubtab === "ballon-dor" ? (
        <div className="annual-awards-body">
          <section className="awards-story-card">
            <h3>Ballon d'Or Winners</h3>
            <p>
              This section is ready for your data. Add entries in
              <code> src/data/annual-awards-data.json </code>
              under <code>ballonDorWinners</code> for each year.
            </p>
            <div className="awards-story-stats">
              {records.map((record) => (
                <span key={record.year}>
                  {record.year}: {record.ballonDorWinners?.length || 0} winners
                </span>
              ))}
            </div>
          </section>
        </div>
      ) : null}
    </section>
  );
};
