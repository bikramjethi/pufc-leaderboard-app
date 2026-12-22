import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { firstEnabled, lastEnabled, matchTypeAhead, readOptions, stepIndex } from "./select-options.js";
import "./Select.css";

const MENU_MAX_HEIGHT = 320;
const EDGE = 8;
const TYPE_AHEAD_MS = 700;

const Chevron = () => (
  <svg className="ui-select__chevron" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M6 9l6 6 6-6" />
  </svg>
);

/**
 * The site's dropdown, a themed replacement for the native <select>. Use it the same way:
 *   <Select value={year} onChange={(e) => setYear(e.target.value)} aria-label="Year">
 *     <option value="2026">2026</option> ...
 *   </Select>
 * Props: value, onChange (gets { target: { value } }, value as a string), disabled, id, aria-label,
 * className (put on the button, e.g. for colour variants), size ("sm" for dense tables).
 * The list opens in a portal so cards with overflow: hidden never clip it, flips upward near the
 * bottom of the screen, and supports arrow keys, Home/End, Enter/Space, Escape, Tab and type-ahead.
 * The button is type="button", so it never submits a surrounding form.
 */
export const Select = ({
  value,
  onChange,
  disabled = false,
  id,
  className = "",
  size = "md",
  "aria-label": ariaLabel,
  children,
}) => {
  const options = useMemo(() => readOptions(children), [children]);
  const current = String(value ?? "");
  const selectedIndex = options.findIndex((option) => option.value === current);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : null;

  const base = useId();
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const typed = useRef({ text: "", timer: null });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [pos, setPos] = useState(null);

  const optionId = (index) => `${base}-opt-${index}`;

  const close = useCallback((refocus = false) => {
    setOpen(false);
    setPos(null);
    if (refocus) triggerRef.current?.focus();
  }, []);

  const openMenu = () => {
    if (disabled) return;
    setActive(selectedIndex >= 0 && !options[selectedIndex].disabled ? selectedIndex : firstEnabled(options));
    setOpen(true);
  };

  const choose = (index) => {
    const option = options[index];
    if (!option || option.disabled) return;
    if (option.value !== current) onChange?.({ type: "change", target: { value: option.value, id }, currentTarget: { value: option.value, id } });
    close(true);
  };

  /** Puts the list under the button (or above it near the bottom of the screen) and keeps it on screen. */
  const place = useCallback(() => {
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!trigger || !menu) return;
    const rect = trigger.getBoundingClientRect();
    const natural = Math.min(menu.scrollHeight, MENU_MAX_HEIGHT);
    const below = window.innerHeight - rect.bottom - EDGE;
    const above = rect.top - EDGE;
    const up = below < natural && above > below;
    const left = Math.max(EDGE, Math.min(rect.left, window.innerWidth - menu.offsetWidth - EDGE));
    setPos({
      left,
      minWidth: rect.width,
      maxHeight: Math.max(120, Math.min(MENU_MAX_HEIGHT, up ? above : below)),
      ...(up ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 }),
    });
  }, []);

  useLayoutEffect(() => {
    if (open) place();
  }, [open, options.length, place]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (triggerRef.current?.contains(event.target) || menuRef.current?.contains(event.target)) return;
      close();
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, close, place]);

  useEffect(() => {
    if (disabled && open) close();
  }, [disabled, open, close]);

  useEffect(() => () => window.clearTimeout(typed.current.timer), []);

  useEffect(() => {
    if (open && active >= 0) document.getElementById(optionId(active))?.scrollIntoView({ block: "nearest" });
    // optionId only depends on `base`, which never changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, active]);

  const typeAhead = (char) => {
    window.clearTimeout(typed.current.timer);
    typed.current.text += char;
    typed.current.timer = window.setTimeout(() => {
      typed.current.text = "";
    }, TYPE_AHEAD_MS);
    const from = open ? active : selectedIndex;
    const hit = matchTypeAhead(options, typed.current.text, from);
    if (hit < 0) return;
    if (!open) openMenu();
    setActive(hit);
  };

  const onKeyDown = (event) => {
    const { key } = event;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(key)) {
        event.preventDefault();
        openMenu();
      } else if (key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        typeAhead(key);
      }
      return;
    }
    if (key === "ArrowDown") setActive((index) => stepIndex(options, index, 1));
    else if (key === "ArrowUp") setActive((index) => stepIndex(options, index, -1));
    else if (key === "Home") setActive(firstEnabled(options));
    else if (key === "End") setActive(lastEnabled(options));
    else if (key === "Enter" || key === " ") choose(active);
    else if (key === "Escape") {
      event.stopPropagation(); // do not also close a modal this dropdown is inside
      close(true);
    } else if (key === "Tab") {
      close();
      return;
    } else if (key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      typeAhead(key);
      event.preventDefault();
      return;
    } else return;
    event.preventDefault();
  };

  const placeholder = !selected || selected.value === "";

  return (
    <div className={`ui-select ui-select--${size}${disabled ? " ui-select--disabled" : ""}`}>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        className={`ui-select__trigger${open ? " ui-select__trigger--open" : ""}${placeholder ? " ui-select__trigger--placeholder" : ""} ${className}`.trim()}
        disabled={disabled}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${base}-list` : undefined}
        aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
        aria-label={ariaLabel}
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={onKeyDown}
        onKeyUp={(event) => {
          if (event.key === " ") event.preventDefault(); // some browsers click a button on Space keyup
        }}
      >
        <span className="ui-select__text">
          <span className="ui-select__label">{selected ? selected.label : ""}</span>
          {/* Hidden copy of every option, so the button is as wide as the longest one (like a native select). */}
          <span className="ui-select__sizer" aria-hidden="true">
            {options.map((option, index) => (
              <span key={index}>{option.label}</span>
            ))}
          </span>
        </span>
        <Chevron />
      </button>

      {open
        ? createPortal(
            <ul
              ref={menuRef}
              id={`${base}-list`}
              role="listbox"
              className="ui-select__menu"
              style={pos ?? { top: 0, left: 0, visibility: "hidden" }}
              onMouseDown={(event) => event.preventDefault()}
              onClick={(event) => event.stopPropagation()} // React bubbles portal clicks to the parents of <Select>; they should not see them
            >
              {options.length === 0 ? <li className="ui-select__empty">No options</li> : null}
              {options.map((option, index) => (
                <li
                  key={index}
                  id={optionId(index)}
                  role="option"
                  aria-selected={index === selectedIndex}
                  aria-disabled={option.disabled || undefined}
                  className={`ui-select__option${index === active ? " ui-select__option--active" : ""}${index === selectedIndex ? " ui-select__option--selected" : ""}${option.disabled ? " ui-select__option--disabled" : ""}`}
                  onMouseEnter={() => !option.disabled && setActive(index)}
                  onClick={() => choose(index)}
                >
                  <span className="ui-select__option-label">{option.label}</span>
                  {index === selectedIndex ? (
                    <svg className="ui-select__check" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                      <path d="M5 12l5 5L20 7" />
                    </svg>
                  ) : null}
                </li>
              ))}
            </ul>,
            document.body
          )
        : null}
    </div>
  );
};
