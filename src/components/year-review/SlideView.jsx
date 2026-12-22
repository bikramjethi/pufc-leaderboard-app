import { MONTH_SLIDE_IDS, slideIcon } from "./slide-meta.js";
import { getDisplayName } from "../../utils/playerDisplayName";
import { formatDay } from "../../utils/year-review/slides.js";

/** Twelve month cards: green with a number, red "–" for a month the player missed, grey when nobody played. */
const MonthGrid = ({ cells }) => (
  <div className="yr-months">
    {cells.map((cell) => (
      <div key={cell.month} className={`yr-month yr-month--${cell.state}`}>
        <span className="yr-month__label">{cell.label}</span>
        <strong className="yr-month__value">{cell.state === "nogames" ? "·" : cell.display}</strong>
        {cell.state === "nogames" ? <span className="yr-month__note">no games</span> : null}
      </div>
    ))}
  </div>
);

const Tile = ({ value, label }) => (
  <div className="yr-tile">
    <strong>{value}</strong>
    <span>{label}</span>
  </div>
);

const NamedList = ({ rows, line }) => (
  <ul className="yr-list">
    {rows.map((row) => (
      <li key={row.name}>
        <strong>{getDisplayName(row.name)}</strong> <span>{line(row)}</span>
      </li>
    ))}
  </ul>
);

/** The extra content under a slide's headline and text, chosen by slide id. */
const Extra = ({ slide }) => {
  const { id, data } = slide;
  if (MONTH_SLIDE_IDS.has(id)) return <MonthGrid cells={data.cells} />;
  switch (id) {
    case "numbers":
      return (
        <div className="yr-tiles">
          <Tile value={data.games} label="games" />
          <Tile value={`${data.wins}-${data.draws}-${data.losses}`} label="W-D-L" />
          <Tile value={data.goals} label="goals" />
          <Tile value={`${data.attendancePercent}%`} label="of group games" />
        </div>
      );
    case "biggest-win":
    case "heaviest-loss":
      return (
        <div className="yr-tiles">
          <Tile value={data.score} label="final score" />
          <Tile value={`${id === "biggest-win" ? "+" : "-"}${data.margin}`} label="goal margin" />
          <Tile value={formatDay(data.ts)} label="the day" />
        </div>
      );
    case "partners":
      return <NamedList rows={data.partners} line={(row) => `${row.wins} wins in ${row.games} games`} />;
    case "nemesis":
      return <NamedList rows={data.nemeses} line={(row) => `beat you ${row.losses} times in ${row.games}`} />;
    case "positions":
      return (
        <div className="yr-chips">
          {data.positions.map((row) => (
            <span key={row.position} className="yr-chip">
              {row.position} · {row.games}
            </span>
          ))}
        </div>
      );
    case "rankings":
      return (
        <ul className="yr-list">
          {data.lines.map((line) => (
            <li key={line.id}>{line.text}</li>
          ))}
        </ul>
      );
    case "awards":
      return (
        <ul className="yr-list yr-list--awards">
          {data.awards.map((award) => (
            <li key={award.id}>
              <span aria-hidden="true">{award.emoji}</span> <strong>{award.title}</strong> <span>{award.text}</span>
            </li>
          ))}
        </ul>
      );
    case "squad-recap":
      return (
        <>
          <div className="yr-tiles">
            <Tile value={data.matches} label="matches" />
            <Tile value={data.goals} label="goals" />
            <Tile value={data.players} label="players" />
          </div>
          {data.topScorers.length > 0 ? (
            <NamedList rows={data.topScorers} line={(row) => `${row.goals} goals`} />
          ) : null}
          {data.matchOfYear ? (
            <p className="yr-note">
              Match of the year: {formatDay(data.matchOfYear.ts)}, {data.matchOfYear.totalGoals} goals
              {Object.keys(data.matchOfYear.scoreline).length === 2
                ? ` (${Object.values(data.matchOfYear.scoreline).join("-")})`
                : ""}
              .
            </p>
          ) : null}
        </>
      );
    case "poster":
      return (
        <>
          <div className="yr-tiles">
            <Tile value={data.games} label="games" />
            <Tile value={`${data.wins}-${data.draws}-${data.losses}`} label="W-D-L" />
            <Tile value={data.goals} label="goals" />
            <Tile value={data.activeMonths} label="active months" />
          </div>
          {data.awards.length > 0 ? <p className="yr-note">🏅 {data.awards.join(" · ")}</p> : null}
        </>
      );
    default:
      return null;
  }
};

/** One slide of the review. */
export const SlideView = ({ slide }) => (
  <div className={`yr-slide yr-slide--${slide.id}`}>
    <div className="yr-slide__icon" aria-hidden="true">
      {slideIcon(slide)}
    </div>
    <h2 className="yr-slide__headline">{slide.headline}</h2>
    <p className="yr-slide__text">{slide.text}</p>
    <Extra slide={slide} />
  </div>
);
