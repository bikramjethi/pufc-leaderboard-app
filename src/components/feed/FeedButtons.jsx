const Svg = ({ children }) => (
  <svg className="feed__icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {children}
  </svg>
);

/** Round-arrow refresh button; the arrow spins while `loading`. */
export const RefreshButton = ({ onClick, loading }) => (
  <button type="button" className="feed__btn feed__btn--ghost" onClick={onClick} disabled={loading} aria-label="Refresh">
    <span className={loading ? "feed__spin" : undefined}>
      <Svg>
        <path d="M21 12a9 9 0 1 1-2.64-6.36" />
        <path d="M21 3v6h-6" />
      </Svg>
    </span>
    <span className="feed__btn-label">{loading ? "Refreshing" : "Refresh"}</span>
  </button>
);

/** The main call to action: a glowing green pill with a plus that turns into a cross when the form is open. */
export const NewThreadButton = ({ open, onClick }) => (
  <button type="button" className="feed__btn feed__btn--primary" onClick={onClick} aria-expanded={open}>
    <span className={`feed__plus${open ? " feed__plus--open" : ""}`}>
      <Svg>
        <path d="M12 5v14M5 12h14" />
      </Svg>
    </span>
    <span className="feed__btn-label">{open ? "Close" : "New thread"}</span>
  </button>
);

export const BackButton = ({ onClick, children }) => (
  <button type="button" className="feed__btn feed__btn--ghost" onClick={onClick}>
    <Svg>
      <path d="M19 12H5M12 19l-7-7 7-7" />
    </Svg>
    <span className="feed__btn-label">{children}</span>
  </button>
);
