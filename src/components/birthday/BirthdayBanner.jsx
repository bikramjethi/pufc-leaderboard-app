import { useEffect, useState } from "react";
import "./Birthday.css";

const DISMISS_KEY = "pufc-birthday-dismissed"; // sessionStorage: the celebration day the banner was closed on
const SPLASH_KEY = "pufc-birthday-splash"; // sessionStorage: the celebration day the big splash was shown on
const CONFETTI_PIECES = 90;
const CONFETTI_SECONDS = 16;
const BALLOONS = ["🎈", "🎈", "🎉", "🎈", "🎂", "🎈", "🎊", "🎈", "🥳", "🎈", "🎁", "🎈"];
const BURSTS = ["🎆", "✨", "🎇", "✨", "🎆"];
const SPLASH_SECONDS = 9;
const COLOURS = ["#f43f5e", "#f59e0b", "#10b981", "#3b82f6", "#a855f7", "#eab308", "#ec4899"];

const readFlag = (key) => {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
};
const writeFlag = (key, value) => {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // storage unavailable: it shows again after a reload
  }
};

// Pieces are spread by index, not at random, so a re-render never reshuffles them.
const confettiStyle = (index) => ({
  left: `${(index * 97) % 100}%`,
  background: COLOURS[index % COLOURS.length],
  animationDelay: `${((index * 37) % 60) / 10}s`,
  animationDuration: `${3.5 + ((index * 13) % 35) / 10}s`,
  transform: `rotate(${(index * 53) % 360}deg)`,
  width: `${6 + (index % 4) * 2}px`,
  height: `${10 + (index % 3) * 3}px`,
});
const balloonStyle = (index) => ({
  left: `${4 + ((index * 83) % 92)}%`,
  animationDelay: `${(index * 0.45) % 4}s`,
  animationDuration: `${6 + (index % 5)}s`,
  fontSize: `${2 + (index % 4) * 0.6}rem`,
});
const burstStyle = (index) => ({
  left: `${10 + index * 20}%`,
  top: `${12 + ((index * 29) % 40)}%`,
  animationDelay: `${index * 0.5}s`,
});

/** The big first-visit splash: giant greeting, balloons rising and fireworks. Closes itself (or on click). */
const Splash = ({ celebration, onClose }) => {
  useEffect(() => {
    const timer = setTimeout(onClose, SPLASH_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <div className="birthday-splash" role="dialog" aria-label="Birthday celebration" onClick={onClose}>
      <div className="birthday-splash__bursts" aria-hidden="true">
        {BURSTS.map((emoji, index) => (
          <span key={index} style={burstStyle(index)}>{emoji}</span>
        ))}
      </div>
      <div className="birthday-splash__balloons" aria-hidden="true">
        {BALLOONS.map((emoji, index) => (
          <span key={index} style={balloonStyle(index)}>{emoji}</span>
        ))}
      </div>
      <div className="birthday-splash__card" onClick={(event) => event.stopPropagation()}>
        <div className="birthday-splash__cake" aria-hidden="true">🎂</div>
        <p className="birthday-splash__kicker">🎉 It's a celebration! 🎉</p>
        <h2 className="birthday-splash__greeting">{celebration.greeting}</h2>
        <button type="button" className="birthday-splash__button" onClick={onClose} autoFocus>
          Let's celebrate! 🥳
        </button>
      </div>
    </div>
  );
};

/**
 * The site-wide birthday celebration: a big splash the first time it is seen in a visit (balloons,
 * fireworks, giant greeting), dense confetti, and a glowing greeting banner (closable for the visit).
 * Motion is switched off for visitors who prefer reduced motion. `celebration` is { key, name,
 * greeting } from useTodaysCelebration. The festive look of the rest of the page comes from the
 * `birthday-day` class the app puts on its root.
 */
export const BirthdayBanner = ({ celebration }) => {
  const [dismissedKey, setDismissedKey] = useState(() => readFlag(DISMISS_KEY));
  const [splash, setSplash] = useState(() => readFlag(SPLASH_KEY) !== celebration.key);
  const [confetti, setConfetti] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setConfetti(false), CONFETTI_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (splash) writeFlag(SPLASH_KEY, celebration.key);
  }, [splash, celebration.key]);

  const closeBanner = () => {
    setDismissedKey(celebration.key);
    writeFlag(DISMISS_KEY, celebration.key);
  };

  return (
    <>
      {confetti ? (
        <div className="birthday-confetti" aria-hidden="true">
          {Array.from({ length: CONFETTI_PIECES }, (_, index) => (
            <span key={index} style={confettiStyle(index)} />
          ))}
        </div>
      ) : null}
      {splash ? <Splash celebration={celebration} onClose={() => setSplash(false)} /> : null}
      {dismissedKey === celebration.key ? null : (
        <div className="birthday-banner" role="status">
          <span className="birthday-banner__icon" aria-hidden="true">🎂</span>
          <span className="birthday-banner__text">{celebration.greeting}</span>
          <span className="birthday-banner__icon" aria-hidden="true">🎉</span>
          <button type="button" className="birthday-banner__close" onClick={closeBanner} aria-label="Close the birthday greeting">
            ×
          </button>
        </div>
      )}
    </>
  );
};
