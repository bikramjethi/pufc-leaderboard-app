import { cloneElement, useEffect, useRef, useState } from "react";
import { startBackgroundAudio } from "../../services/backgroundAudio.js";
import { rememberEntered } from "./entryState.js";
import "./EntryScreen.css";

const LEAVE_MS = 900; // matches the exit animation in EntryScreen.css
const TITLE = ["P", "U", "F", "C"];
const TAGLINE = ["Leaderboard", "Cards", "Stories"];

// Drifting sparks: fixed numbers so the screen looks the same on every load.
const SPARKS = Array.from({ length: 24 }, (_, i) => ({
  x: `${(i * 37 + 11) % 100}%`,
  size: `${3 + ((i * 5) % 6)}px`,
  duration: `${7 + ((i * 3) % 8)}s`,
  delay: `${-((i * 7) % 11)}s`,
}));

// Pitch markings, drawn line by line (each shape's pathLength is 1 so one dash trick fits all).
const PITCH = [
  <rect key="touch" x="30" y="40" width="340" height="520" rx="6" />,
  <line key="half" x1="30" y1="300" x2="370" y2="300" />,
  <circle key="centre" cx="200" cy="300" r="52" />,
  <rect key="box-top" x="110" y="40" width="180" height="80" />,
  <rect key="box-bottom" x="110" y="480" width="180" height="80" />,
  <rect key="six-top" x="155" y="40" width="90" height="34" />,
  <rect key="six-bottom" x="155" y="526" width="90" height="34" />,
];

/**
 * Full-screen "tap to start" welcome. The tap is also the gesture that lets the browser play the
 * background music, so the music starts here rather than waiting for a stray click later.
 */
export const EntryScreen = () => {
  const [phase, setPhase] = useState("waiting"); // waiting -> leaving -> gone
  const timer = useRef(null);

  useEffect(() => {
    if (phase === "gone") return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden"; // nothing scrolls behind the screen
    return () => {
      document.body.style.overflow = previous;
    };
  }, [phase]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const enter = () => {
    if (phase !== "waiting") return;
    startBackgroundAudio(); // straight from the tap: browsers (iOS especially) require it
    rememberEntered();
    setPhase("leaving");
    timer.current = setTimeout(() => setPhase("gone"), LEAVE_MS);
  };

  if (phase === "gone") return null;

  return (
    // The whole screen is the tap target; the button inside is for keyboards and screen readers.
    <div
      className={`entry${phase === "leaving" ? " entry--leaving" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to PUFC"
      onClick={enter}
    >
      <div className="entry__glow" aria-hidden="true" />
      <svg className="entry__pitch" viewBox="0 0 400 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        {PITCH.map((shape, i) => cloneElement(shape, { pathLength: 1, style: { "--i": i } }))}
      </svg>
      <div className="entry__sparks" aria-hidden="true">
        {SPARKS.map((spark, i) => (
          <span
            key={i}
            style={{ "--x": spark.x, "--size": spark.size, "--duration": spark.duration, "--delay": spark.delay }}
          />
        ))}
      </div>

      <div className="entry__centre">
        <div className="entry__stage" aria-hidden="true">
          <span className="entry__ring" />
          <span className="entry__ring entry__ring--late" />
          <span className="entry__ball">⚽</span>
          <span className="entry__shadow" />
        </div>
        <div className="entry__title" aria-hidden="true">
          {TITLE.map((letter, i) => (
            <span key={letter} style={{ "--i": i }}>
              {letter}
            </span>
          ))}
        </div>
        <p className="entry__tagline" aria-hidden="true">
          {TAGLINE.map((word, i) => (
            <span key={word} style={{ "--i": i }}>
              {word}
            </span>
          ))}
        </p>
      </div>

      <button type="button" className="entry__cta" autoFocus>
        <span className="entry__cta-text">Tap to start the experience</span>
      </button>
    </div>
  );
};
