import { useState } from "react";
import { RatedByWhom } from "./RatedByWhom.jsx";
import { WhoRatedWhom } from "./WhoRatedWhom.jsx";

const VIEWS = [
  { id: "who-rated-whom", label: "Who rated whom", Component: WhoRatedWhom },
  { id: "rated-by-whom", label: "Rated by whom", Component: RatedByWhom },
];

/** Admin only. Rating Insights has two views: pick a member (who they rated) or pick a player (who rated them). */
export const RatingInsightsPanel = () => {
  const [view, setView] = useState(VIEWS[0].id);
  const { Component } = VIEWS.find((item) => item.id === view);

  return (
    <div className="player-admin-panel">
      <h3>Rating Insights</h3>
      <div className="stats-view-tabs" role="tablist" aria-label="Rating insight views">
        {VIEWS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={view === item.id}
            className={`stats-view-tab ${view === item.id ? "active" : ""}`}
            onClick={() => setView(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <Component />
    </div>
  );
};
