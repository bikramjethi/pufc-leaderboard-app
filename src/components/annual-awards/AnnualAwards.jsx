import { useMemo, useState } from "react";
import annualAwardsSeed from "../../data/annual-awards-data.json";
import { usePlayerPhotos } from "../../hooks/usePlayerPhotos.js";
import { useBallonDorAwards } from "../../hooks/useBallonDorAwards.js";
import { mergeBallonDorAwards } from "../../utils/ballon-dor.js";
import { useIsMember } from "../../context/member-context.js";
import { MemberName } from "../member-highlight";
import "./AnnualAwards.css";

const normalizeWinners = (winners) =>
  (Array.isArray(winners) ? winners : []).map((winner) => ({
    playerName: String(winner?.playerName || "").trim(),
    playerPhoto: String(winner?.playerPhoto || "").trim(),
    matchesPlayed: Number(winner?.matchesPlayed || 0),
    goalsScored: Number(winner?.goalsScored || 0),
    role: String(winner?.role || "").trim(),
  }));

const getValidWinners = (winners) =>
  (Array.isArray(winners) ? winners : []).filter((winner) => String(winner?.playerName || "").trim());

const normalizeYears = (records) =>
  (Array.isArray(records) ? records : [])
    .map((record) => ({
      year: Number(record?.year || 0),
      goldenBootWinners: normalizeWinners(record?.goldenBootWinners),
      ballonDorWinners: normalizeWinners(record?.ballonDorWinners),
    }))
    .filter((record) => Number.isFinite(record.year) && record.year > 0)
    .sort((a, b) => b.year - a.year);

const WinnerCard = ({ winner, index }) => {
  const photoFor = usePlayerPhotos();
  const rank = index + 1;
  const isMe = useIsMember(winner.playerName);
  return (
    <article
      className={`golden-boot-card rank-${rank}${isMe ? " member-row-highlight" : ""}`}
      style={{ backgroundImage: `url(${photoFor(winner.playerName, winner.playerPhoto)})` }}
    >
      <div className="golden-boot-overlay" />
      <div className="golden-boot-card-content">
        <div className="golden-boot-rank">
          <span>{rank === 1 ? "🥇" : rank === 2 ? "🥈" : "🥉"}</span>
          <strong>#{rank}</strong>
        </div>
        <h4 className="golden-boot-player">
          {winner.playerName ? (
            <MemberName name={winner.playerName}>{winner.playerName}</MemberName>
          ) : (
            "TBD"
          )}
        </h4>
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
  // A Ballon d'Or vote published as final in Admins Corner replaces that year's podium from the file.
  const liveBallonDor = useBallonDorAwards();
  const records = useMemo(() => normalizeYears(mergeBallonDorAwards(annualAwardsSeed, liveBallonDor)), [liveBallonDor]);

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
                {getValidWinners(record.goldenBootWinners).slice(0, 3).length ? (
                  getValidWinners(record.goldenBootWinners)
                    .slice(0, 3)
                    .map((winner, index) => (
                      <WinnerCard key={`${winner.playerName}-${index + 1}`} winner={winner} index={index} />
                    ))
                ) : (
                  <p className="awards-empty-copy">No winners added yet for {record.year}.</p>
                )}
              </div>
            </section>
          ))}
        </div>
      ) : null}

      {activeSubtab === "ballon-dor" ? (
        <div className="annual-awards-body">
          {records.map((record) => (
            <section className="golden-boot-year-section" key={record.year}>
              <h3 className="golden-boot-year-heading">{record.year} Ballon d'Or</h3>
              <div className="golden-boot-grid">
                {getValidWinners(record.ballonDorWinners).slice(0, 3).length ? (
                  getValidWinners(record.ballonDorWinners)
                    .slice(0, 3)
                    .map((winner, index) => (
                      <WinnerCard key={`${winner.playerName}-${index + 1}`} winner={winner} index={index} />
                    ))
                ) : (
                  <p className="awards-empty-copy">No Ballon d'Or winners added yet for {record.year}.</p>
                )}
              </div>
            </section>
          ))}
        </div>
      ) : null}
    </section>
  );
};
