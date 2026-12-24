import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { placeCard } from "../../utils/tour.js";
import "./Tour.css";

const FIND_TIMEOUT_MS = 5000; // some anchors only render once their tab has loaded its data
const FIND_EVERY_MS = 150;
const PAD = 6; // breathing room around the highlighted element
const PHONE_QUERY = "(max-width: 768px)";

const viewportSize = () => ({ width: window.innerWidth, height: window.innerHeight });

/** The element's box, padded and kept inside the screen (a tall page area is highlighted as far as it shows). */
const measure = (element) => {
  const box = element.getBoundingClientRect();
  const { width, height } = viewportSize();
  const top = Math.max(box.top - PAD, 0);
  const left = Math.max(box.left - PAD, 0);
  const bottom = Math.min(box.bottom + PAD, height);
  const right = Math.min(box.right + PAD, width);
  return { top, left, width: Math.max(right - left, 0), height: Math.max(bottom - top, 0) };
};

/**
 * One step of the guided tour: dims the page, highlights the step's anchor (an element marked
 * data-tour="...") and shows a card with Next, Skip (this step) and Skip tour. It first opens the
 * step's tab, then waits for the anchor; a step whose anchor never shows up is skipped quietly.
 * Clicks outside the card do nothing, so the page cannot be changed mid-tour.
 */
export const Tour = ({ step, index, total, onNext, onSkipTour, onNavigate }) => {
  const [rect, setRect] = useState(null);
  // undefined = not measured yet, null = pinned to the bottom of the screen, { top, left } = beside the highlight
  const [cardPos, setCardPos] = useState(undefined);
  const targetRef = useRef(null);
  const cardRef = useRef(null);
  const nextRef = useRef(null);

  const latest = useRef({});
  useEffect(() => {
    latest.current = { onNext, onNavigate, onSkipTour };
  });

  // Open the step's tab, then look for its anchor until it shows up (or give up and move on).
  const stepId = step?.id;
  const stepTab = step?.tabId;
  const stepAnchor = step?.anchor;
  const stepActivate = step?.activate;
  useEffect(() => {
    if (!stepId) return undefined;
    setRect(null);
    setCardPos(undefined);
    targetRef.current = null;
    if (stepTab) latest.current.onNavigate(stepTab);
    const startedAt = Date.now();
    let cancelled = false;
    let timer;
    const find = () => {
      if (cancelled) return;
      const element = document.querySelector(`[data-tour="${stepAnchor}"]`);
      const box = element?.getBoundingClientRect();
      if (element && box.width > 0 && box.height > 0) {
        // A step about one view of a tab (e.g. a chart layout) first selects that view.
        const switcher = stepActivate ? document.querySelector(`[data-tour="${stepActivate}"]`) : null;
        if (switcher?.getAttribute("aria-selected") === "false") switcher.click();
        targetRef.current = element;
        element.scrollIntoView({ block: box.height > window.innerHeight * 0.6 ? "start" : "center", behavior: "auto" });
        setRect(measure(element));
        return;
      }
      if (Date.now() - startedAt > FIND_TIMEOUT_MS) latest.current.onNext();
      else timer = setTimeout(find, FIND_EVERY_MS);
    };
    timer = setTimeout(find, FIND_EVERY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [stepId, stepTab, stepAnchor, stepActivate]);

  // Keep the highlight on the element while the page scrolls or resizes.
  const found = rect !== null;
  useEffect(() => {
    const element = targetRef.current;
    if (!found || !element) return undefined;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setRect(measure(element)));
    };
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    observer?.observe(element);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      observer?.disconnect();
    };
  }, [found, stepId]);

  // Put the card beside the highlight; on a phone, or when it fits nowhere, it sits at the bottom.
  useLayoutEffect(() => {
    if (!rect || !cardRef.current) return;
    if (window.matchMedia?.(PHONE_QUERY).matches) {
      setCardPos(null);
      return;
    }
    const { offsetWidth, offsetHeight } = cardRef.current;
    setCardPos(placeCard(rect, { width: offsetWidth, height: offsetHeight }, viewportSize()));
  }, [rect, stepId]);
  useEffect(() => {
    if (found) nextRef.current?.focus();
  }, [found, stepId]);

  const handleKeyDown = useCallback((event) => {
    if (event.key === "Escape") latest.current.onSkipTour();
  }, []);

  if (!step || !rect) return null;
  const isLast = index + 1 >= total;

  return (
    <div className="tour" onKeyDown={handleKeyDown}>
      <div className="tour__shield" />
      <div
        className="tour__spotlight"
        style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }}
        aria-hidden="true"
      />
      <div
        ref={cardRef}
        className={`tour__card${cardPos === null ? " tour__card--docked" : ""}`}
        style={cardPos ? { top: cardPos.top, left: cardPos.left } : cardPos === undefined ? { visibility: "hidden" } : undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
      >
        <p className="tour__count">
          {index + 1} of {total}
        </p>
        <h3 id="tour-title" className="tour__title">
          {step.title}
        </h3>
        <p className="tour__text">{step.text}</p>
        <div className="tour__actions">
          <button type="button" className="tour__link" onClick={onSkipTour}>
            Skip tour
          </button>
          {isLast ? null : (
            <button type="button" className="tour__link" onClick={onNext}>
              Skip
            </button>
          )}
          <button type="button" className="tour__next" ref={nextRef} onClick={onNext}>
            {isLast ? "Done" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
};
