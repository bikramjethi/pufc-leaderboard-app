import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getDisplayName } from "../../utils/playerDisplayName";
import { SlideView } from "./SlideView.jsx";
import { shareSlideImage } from "./share-image.js";
import "./YearReview.css";

const SWIPE_PX = 50;
const SHARE_NOTES = { shared: "Shared ✓", downloaded: "Image saved ✓", cancelled: "" };

/**
 * The story-style review: full screen, one slide at a time. Next/Back buttons, the arrow keys, a tap
 * on the sides or a swipe move through it; Esc or the cross closes it. `review` is the engine's
 * result ({ year, memberName, slides }); `onClose` is called when the member is done.
 */
export const YearReview = ({ review, onClose }) => {
  const { slides, year, memberName } = review;
  const [index, setIndex] = useState(0);
  const [note, setNote] = useState("");
  const [sharing, setSharing] = useState(false);
  const touchStart = useRef(null);
  const last = slides.length - 1;
  const slide = slides[index];

  const go = useCallback(
    (step) => {
      setNote("");
      setIndex((current) => Math.min(last, Math.max(0, current + step)));
    },
    [last]
  );

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
      else if (event.key === "ArrowRight") go(1);
      else if (event.key === "ArrowLeft") go(-1);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [go, onClose]);

  const share = async () => {
    setSharing(true);
    setNote("");
    try {
      setNote(SHARE_NOTES[await shareSlideImage({ slide, year, name: getDisplayName(memberName) })]);
    } catch (e) {
      setNote(e?.message || "Could not share the image.");
    } finally {
      setSharing(false);
    }
  };

  const onTouchEnd = (event) => {
    const start = touchStart.current;
    touchStart.current = null;
    if (start === null) return;
    const delta = event.changedTouches[0].clientX - start;
    if (Math.abs(delta) >= SWIPE_PX) go(delta < 0 ? 1 : -1);
  };

  return createPortal(
    <div className="yr" role="dialog" aria-modal="true" aria-label={`Your ${year} year in review`}>
      <div className="yr__bars" aria-hidden="true">
        {slides.map((item, position) => (
          <span key={item.id} className={`yr__bar${position <= index ? " yr__bar--done" : ""}`} />
        ))}
      </div>
      <button type="button" className="yr__close" onClick={onClose} aria-label="Close">
        ✕
      </button>

      <div
        className="yr__stage"
        onTouchStart={(event) => {
          touchStart.current = event.touches[0].clientX;
        }}
        onTouchEnd={onTouchEnd}
      >
        <button type="button" className="yr__tap yr__tap--back" onClick={() => go(-1)} aria-label="Previous slide" disabled={index === 0} />
        <SlideView key={slide.id} slide={slide} />
        <button type="button" className="yr__tap yr__tap--next" onClick={() => go(1)} aria-label="Next slide" disabled={index === last} />
      </div>

      <div className="yr__footer">
        <button type="button" className="yr__btn" onClick={() => go(-1)} disabled={index === 0}>
          Back
        </button>
        <button type="button" className="yr__btn yr__btn--share" onClick={share} disabled={sharing}>
          {sharing ? "Preparing..." : "📤 Share this slide"}
        </button>
        {index === last ? (
          <button type="button" className="yr__btn yr__btn--primary" onClick={onClose}>
            Done
          </button>
        ) : (
          <button type="button" className="yr__btn yr__btn--primary" onClick={() => go(1)}>
            Next
          </button>
        )}
      </div>
      <p className="yr__note" role="status">
        {note}
      </p>
    </div>,
    document.body
  );
};
