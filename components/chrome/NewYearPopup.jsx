'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import '../../styles/newyear-popup.css';

// New Year offer popup ("New Year, Move to Shopify").
//
// When it shows:
//   1st time — 6 seconds after the site is opened.
//   2nd time — 20 seconds after the visitor closes the 1st one.
//   Never more than 2 times per browser session (kept in sessionStorage, so reloads and
//   page-to-page navigation don't restart the count).
const APP_URL = 'https://apps.shopify.com/shift-it-now';
// 12 midnight (IST) at the end of 31 December.
const OFFER_ENDS_AT = new Date('2027-01-01T00:00:00+05:30').getTime();
const FIRST_DELAY_MS = 6000;
const SECOND_DELAY_MS = 20000;
const MAX_SHOWS = 2;
const STORAGE_KEY = 'sin-newyear-popup';

// The design is a fixed 560 x 600 card; it is scaled down to fit small screens.
const CARD_WIDTH = 560;
const CARD_HEIGHT = 600;
const SCREEN_GAP = 24;

const readSaved = () => {
  try {
    const data = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY));
    return { shown: Number(data?.shown) || 0, closedAt: Number(data?.closedAt) || 0 };
  } catch {
    return { shown: 0, closedAt: 0 };
  }
};

const writeSaved = (value) => {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Storage blocked (private mode etc.): the in-memory copy still enforces the limit until reload.
  }
};

const fitScale = () =>
  Math.min(
    1,
    (window.innerWidth - SCREEN_GAP) / CARD_WIDTH,
    (window.innerHeight - SCREEN_GAP) / CARD_HEIGHT,
  );

const pad = (n) => String(n).padStart(2, '0');

function splitTime(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    days: pad(Math.floor(total / 86400)),
    hours: pad(Math.floor((total % 86400) / 3600)),
    mins: pad(Math.floor((total % 3600) / 60)),
    secs: pad(total % 60),
  };
}

export default function NewYearPopup() {
  const [open, setOpen] = useState(false);
  const [scale, setScale] = useState(1);
  const [timeLeft, setTimeLeft] = useState(0);

  const saved = useRef({ shown: 0, closedAt: 0 });
  const timer = useRef(null);
  const dialog = useRef(null);
  const closeButton = useRef(null);
  const ctaLink = useRef(null);
  const previousFocus = useRef(null);

  const show = useCallback(() => {
    if (Date.now() >= OFFER_ENDS_AT) return; // offer ended while waiting
    saved.current = { shown: saved.current.shown + 1, closedAt: 0 };
    writeSaved(saved.current);
    previousFocus.current = document.activeElement;
    setScale(fitScale());
    setTimeLeft(OFFER_ENDS_AT - Date.now());
    setOpen(true);
  }, []);

  const schedule = useCallback(
    (delay) => {
      clearTimeout(timer.current);
      timer.current = setTimeout(show, delay);
    },
    [show],
  );

  const close = useCallback(() => {
    setOpen(false);
    saved.current = { ...saved.current, closedAt: Date.now() };
    writeSaved(saved.current);
    if (saved.current.shown < MAX_SHOWS) schedule(SECOND_DELAY_MS);
    const toRestore = previousFocus.current;
    if (toRestore && toRestore.isConnected && typeof toRestore.focus === 'function') {
      toRestore.focus({ preventScroll: true });
    }
  }, [schedule]);

  // Decide when (and whether) to show the popup once the page is open.
  useEffect(() => {
    if (Date.now() >= OFFER_ENDS_AT) return undefined; // offer is over, nothing to promote
    saved.current = readSaved();
    const { shown, closedAt } = saved.current;
    if (shown >= MAX_SHOWS) return undefined;

    if (shown === 0) {
      // Count the 6 seconds from when the page opened, not from when React finished hydrating.
      schedule(Math.max(0, FIRST_DELAY_MS - performance.now()));
    } else {
      // The 1st popup was already shown earlier this session (page reload / new page load):
      // keep the 20 second gap counted from when it was closed.
      const wait = closedAt ? closedAt + SECOND_DELAY_MS - Date.now() : SECOND_DELAY_MS;
      schedule(Math.min(SECOND_DELAY_MS, Math.max(0, wait)));
    }
    return () => clearTimeout(timer.current);
  }, [schedule]);

  // While open: live countdown, resize fit, Escape to close, keep Tab inside the dialog.
  useEffect(() => {
    if (!open) return undefined;

    const tick = setInterval(() => {
      const left = OFFER_ENDS_AT - Date.now();
      setTimeLeft(left);
      if (left <= 0) close(); // offer over
    }, 1000);
    const onResize = () => setScale(fitScale());
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        close();
      } else if (event.key === 'Tab') {
        const root = dialog.current;
        const first = closeButton.current;
        const last = ctaLink.current;
        if (!root || !first || !last) return;
        const active = document.activeElement;
        if (event.shiftKey && (active === first || active === root)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && active === last) {
          event.preventDefault();
          first.focus();
        } else if (!root.contains(active)) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('resize', onResize);
    document.addEventListener('keydown', onKeyDown);
    dialog.current?.focus({ preventScroll: true });

    return () => {
      clearInterval(tick);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, close]);

  if (!open) return null;

  const { days, hours, mins, secs } = splitTime(timeLeft);

  return (
    <div
      className="xp-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div
        ref={dialog}
        className="xp-pop"
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="New Year offer: 30% off every plan"
        style={{ width: CARD_WIDTH * scale, height: CARD_HEIGHT * scale }}
      >
        <div className="xp-card" style={{ transform: `scale(${scale})` }}>
          {/* First in DOM order so Tab starts on it; it is absolutely positioned top-right. */}
          <button
            ref={closeButton}
            type="button"
            className="xp-close"
            aria-label="Close"
            onClick={close}
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="4"
              aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>

          <svg
            className="xp-fireworks"
            viewBox="0 0 560 600"
            fill="none"
            strokeWidth="3"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path
              className="xp-burst"
              stroke="#ffc84a"
              d="M96 56v24M96 132v24M46 106h24M122 106h24M61 71l17 17M114 124l17 17M131 71l-17 17M78 124l-17 17"
            />
            <path
              className="xp-burst xp-burst--2"
              stroke="#4da3ff"
              d="M466 96v21M466 159v21M424 138h21M487 138h21M436 108l15 15M481 153l15 15M496 108l-15 15M451 153l-15 15"
            />
            <path
              className="xp-burst xp-burst--3"
              stroke="#ff6b81"
              d="M416 40v12M416 70v12M395 61h12M425 61h12"
            />
            <g fill="#ffffff">
              <circle cx="180" cy="44" r="2" />
              <circle cx="52" cy="220" r="2" />
              <circle cx="520" cy="240" r="2" />
            </g>
          </svg>

          <div className="xp-content">
            <p className="xp-kicker">Happy New Year 2027</p>
            <h2 className="xp-title">
              New Year,
              <br />
              Move to Shopify
            </h2>
            <p className="xp-offer">
              Get <strong>30% off every plan</strong> on the
              <br />
              ShiftItNow Shopify migration app.
            </p>
            <p className="xp-note">
              Move from Wix, WooCommerce, Magento and more.
              <br />
              Products, customers, orders, pages and posts.
            </p>
            <p className="xp-ends">Offer ends in</p>
            <div className="xp-timer" role="timer" aria-label="Offer ends in">
              {[
                [days, 'DAYS'],
                [hours, 'HOURS'],
                [mins, 'MINS'],
                [secs, 'SECS'],
              ].map(([value, label]) => (
                <div className="xp-unit" key={label}>
                  <span className="xp-num">{value}</span>
                  <span className="xp-label">{label}</span>
                </div>
              ))}
            </div>
            <a
              ref={ctaLink}
              className="xp-cta"
              href={APP_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Claim My 30% Off
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
