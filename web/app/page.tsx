"use client";
import { useEffect, useRef, useState } from "react";
import { lookup, suggest } from "../lib/api";
import { t } from "../lib/i18n";
import MapView from "./mapView";

type SuggestItem = { address: string; lat?: number; lng?: number };

const BADGE = {
  LEAD: { text: "#a61111", bg: "#fff1f1", dot: "#e53935", label: "badge.LEAD" },
  GALVANIZED_REQUIRING_REPLACEMENT: {
    text: "#7a3b00",
    bg: "#fff6e9",
    dot: "#fb8c00",
    label: "badge.GALVANIZED_REQUIRING_REPLACEMENT",
  },
  UNKNOWN: { text: "#3f3f46", bg: "#f6f6f7", dot: "#9e9e9e", label: "badge.UNKNOWN" },
  NON_LEAD: { text: "#0f5132", bg: "#ecf7ef", dot: "#43a047", label: "badge.NON_LEAD" },
} as const;

export default function Page() {
  const [addr, setAddr] = useState("");
  const [locale, setLocale] = useState<"en" | "es">("en");
  const [res, setRes] = useState<any>(null);
  const [err, setErr] = useState<string>();
  const [loading, setLoading] = useState(false);

  const [openSug, setOpenSug] = useState(false);
  const [sugs, setSugs] = useState<SuggestItem[]>([]);
  const [highlight, setHighlight] = useState(-1);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (addr.trim().length < 2) {
      setSugs([]);
      setOpenSug(false);
      return;
    }
    const id = setTimeout(async () => {
      try {
        const data = await suggest(addr, 8);
        setSugs(data.items || []);
        setOpenSug((data.items || []).length > 0);
      } catch {
        setSugs([]);
        setOpenSug(false);
      }
    }, 180);
    return () => clearTimeout(id);
  }, [addr]);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (!boxRef.current?.contains(e.target as Node)) setOpenSug(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  async function runLookup(address: string) {
    setLoading(true);
    setErr(undefined);
    try {
      const r = await lookup(address, locale);
      setRes(r);
    } catch (e: any) {
      setErr(e?.message || "Lookup failed");
    } finally {
      setLoading(false);
    }
  }
  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!addr.trim()) return;
    setOpenSug(false);
    await runLookup(addr);
  }
  async function selectSuggestion(s: SuggestItem) {
    setAddr(s.address);
    setOpenSug(false);
    if (s.lat && s.lng) setRes((prev: any) => ({ ...prev, lat: s.lat, lng: s.lng }));
    await runLookup(s.address);
  }
  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!openSug || sugs.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(h + 1, sugs.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(h - 1, 0));
    } else if (e.key === "Enter" && highlight >= 0) {
      e.preventDefault();
      selectSuggestion(sugs[highlight]);
    } else if (e.key === "Escape") setOpenSug(false);
  }

  const badge = res ? BADGE[res.classification as keyof typeof BADGE] : undefined;

  return (
    <div className="page">
      {/* Ambient gradient + pattern */}
      <div className="bg" aria-hidden />

      {/* Header */}
      <header className="header">
        <h1 className="title">
          <span className="logoDot" /> Lead service line lookup
        </h1>
        <label className="lang">
          <span className="langLabel" aria-hidden>🌐</span>
          <select
            value={locale}
            onChange={(e) => setLocale(e.target.value as any)}
            aria-label="Language"
          >
            <option value="en">EN</option>
            <option value="es">ES</option>
          </select>
        </label>
      </header>

      {/* Search */}
      <form onSubmit={onSubmit} ref={boxRef} className="searchRow" role="search">
        <div className="searchBox" aria-live="polite">
          <span className="searchIcon" aria-hidden>
            {/* magnifier */}
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
              <path d="M20 20L17 17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </span>
          <input
            value={addr}
            onChange={(e) => {
              setAddr(e.target.value);
              setHighlight(-1);
            }}
            onKeyDown={onKeyDown}
            onFocus={() => sugs.length && setOpenSug(true)}
            placeholder={t("search.placeholder", locale)}
            aria-label="Address"
            className="searchInput"
          />
          <button type="submit" disabled={loading} className="cta">
            {loading ? (
              <span className="spinner" aria-hidden />
            ) : (
              <span className="ctaText">{t("cta.lookup", locale)}</span>
            )}
          </button>

          {/* Autosuggest */}
          {openSug && sugs.length > 0 && (
            <div className="suggestions" role="listbox">
              {sugs.map((s, i) => (
                <div
                  key={s.address + i}
                  role="option"
                  aria-selected={i === highlight}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => selectSuggestion(s)}
                  onMouseEnter={() => setHighlight(i)}
                  className={`suggestion ${i === highlight ? "isActive" : ""}`}
                >
                  <span className="sugIcon" aria-hidden />
                  <span className="sugAddress">{s.address}</span>
                  {s.lat != null && s.lng != null && (
                    <span className="coords">
                      {s.lat.toFixed(5)}, {s.lng.toFixed(5)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </form>

      {/* Error */}
      {err && (
        <div role="alert" className="toast error">
          <strong>Oops.</strong> {err}
        </div>
      )}

      {/* Result */}
      {res && (
        <section
          className="card result"
          style={
            {
              // dynamic accent for the border glow
              ["--accent" as any]: badge?.dot,
              ["--accentText" as any]: badge?.text,
              ["--accentBg" as any]: badge?.bg,
            } as React.CSSProperties
          }
        >
          <div className="resultHead">
            <span className="dot" />
            <strong className="resultLabel" style={{ color: "var(--accentText)" }}>
              {t(`badge.${res.classification}`, locale)}
            </strong>
            <span className="utility">{res.utility?.name}</span>
          </div>

          <p className="muted">{t("disclaimer", locale)}</p>

          <div className="links">
            <a
              className="link"
              href={res.links?.inventory || "#"}
              target="_blank"
              rel="noreferrer"
            >
              {t("links.request_test", locale)}
            </a>
            <a
              className="link"
              href={res.links?.protect_your_tap}
              target="_blank"
              rel="noreferrer"
            >
              {t("links.protect_your_tap", locale)}
            </a>
          </div>
        </section>
      )}

      {/* Map + legend */}
      <section className="mapWrap">
        <MapView
          lat={res?.lat}
          lng={res?.lng}
          popupKind={res?.classification}
          popupHTML={
            res
              ? `<div class="llp">
                  <div class="llp__pill">
                    <span class="llp__dot"></span>
                    ${t(`badge.${res.classification}`, locale)}
                  </div>
                  <div class="llp__util">${res.utility?.name ?? ""}</div>
                </div>`
              : undefined
          }
        />

        <div className="legend">
          {Object.values(BADGE).map((b, i) => (
            <span key={i} className="chip">
              <span className="chipDot" style={{ background: b.dot }} />
              {t(b.label as any, locale)}
            </span>
          ))}
        </div>
      </section>

      {/* Styles */}
      <style jsx>{`
        /* ---- Theme tokens ---- */
        :global(:root) {
          --bg: #0b0c10;
          --panel: rgba(255, 255, 255, 0.6);
          --panel-strong: rgba(255, 255, 255, 0.9);
          --text: #0b1220;
          --muted: #5b6476;
          --ring: 0 0 0 3px rgba(59, 130, 246, 0.35);
        }
        @media (prefers-color-scheme: dark) {
          :global(:root) {
            --panel: rgba(17, 18, 24, 0.55);
            --panel-strong: rgba(22, 24, 31, 0.75);
            --text: #eef2ff;
            --muted: #98a2b3;
          }
        }
          /* --- MapLibre popup restyle (global selectors are required) --- */
          :global(.maplibregl-popup.leadline-popup) {
            /* soft drop shadow + rounded corners */
            filter: drop-shadow(0 14px 32px rgba(2,6,23,.28));
          }
          :global(.maplibregl-popup.leadline-popup .maplibregl-popup-content) {
            border-radius: 14px;
            padding: 14px 16px 12px;
            background: #ffffff;
            border: 1px solid #e6e6e6;
            box-shadow: 0 1px 0 rgba(255,255,255,.7) inset;
            max-width: 320px;
          }

          /* hide the little triangle “tip” if you want a card look */
          :global(.maplibregl-popup.leadline-popup .maplibregl-popup-tip) {
            display: none;
          }

          /* close button style */
          :global(.maplibregl-popup.leadline-popup .maplibregl-popup-close-button) {
            top: 8px;
            right: 8px;
            border-radius: 10px;
            background: #0f172a;
            color: #fff;
            width: 24px;
            height: 24px;
            line-height: 24px;
            font-weight: 700;
            box-shadow: 0 6px 16px rgba(2,6,23,.25);
          }
          :global(.maplibregl-popup.leadline-popup .maplibregl-popup-close-button:hover) {
            filter: brightness(1.1);
          }

          /* content you injected (llp = leadline popup) */
          :global(.leadline-popup .llp) { font: 14px/1.35 Inter, system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif; color:#0b1220; }
          :global(.leadline-popup .llp__pill) {
            display: inline-flex; align-items: center; gap: 8px;
            padding: 6px 10px; border-radius: 999px;
            font-weight: 700; margin-bottom: 6px;
            background: #f3f4f6; color: #111827;
          }
          :global(.leadline-popup .llp__dot) {
            width: 10px; height: 10px; border-radius: 50%;
            box-shadow: 0 0 0 2px #fff inset, 0 0 0 1px rgba(0,0,0,.12);
          }

          /* utility name */
          :global(.leadline-popup .llp__util) { font-size: 13px; opacity: .9; }

          /* per-classification accents */
          :global(.leadline-popup--LEAD .llp__pill) { background:#fde8e8; color:#9b1c1c; }
          :global(.leadline-popup--LEAD .llp__dot) { background:#e53935; }

          :global(.leadline-popup--GALVANIZED_REQUIRING_REPLACEMENT .llp__pill) { background:#fff3e0; color:#8a3b00; }
          :global(.leadline-popup--GALVANIZED_REQUIRING_REPLACEMENT .llp__dot) { background:#fb8c00; }

          :global(.leadline-popup--UNKNOWN .llp__pill) { background:#f5f5f5; color:#4b5563; }
          :global(.leadline-popup--UNKNOWN .llp__dot) { background:#9e9e9e; }

          :global(.leadline-popup--NON_LEAD .llp__pill) { background:#e8f5e9; color:#14532d; }
          :global(.leadline-popup--NON_LEAD .llp__dot) { background:#43a047; }

        .page {
          position: relative;
          min-height: 100dvh;
          padding: 28px 22px 28px;
          color: var(--text);
          overflow-x: hidden;
        }
        .bg {
          position: fixed;
          inset: -20vmax;
          background:
            radial-gradient(40vmax 40vmax at 10% 0%, rgba(0, 122, 255, .25), transparent 60%),
            radial-gradient(50vmax 50vmax at 100% 10%, rgba(99, 102, 241, .25), transparent 60%),
            radial-gradient(60vmax 60vmax at 50% 90%, rgba(16, 185, 129, .2), transparent 60%),
            linear-gradient(180deg, #f7fafc, #eef2ff);
          filter: saturate(1.1);
          z-index: -2;
        }

        .header {
          max-width: 1100px;
          margin: 0 auto 18px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }
        .title {
          margin: 0;
          font-size: clamp(26px, 3.4vw, 40px);
          font-weight: 900;
          letter-spacing: -0.02em;
          background: linear-gradient(90deg, #0f172a, #334155 40%, #111827 100%);
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .logoDot {
          width: 12px;
          height: 12px;
          border-radius: 50%;
          background: conic-gradient(from 0deg, #3b82f6, #22c55e, #a855f7, #3b82f6);
          filter: saturate(1.3);
          box-shadow: 0 0 0 2px rgba(255,255,255,.6), 0 6px 22px rgba(59,130,246,.5);
        }

        .lang {
          position: relative;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 6px 10px;
          border-radius: 12px;
          background: var(--panel);
          backdrop-filter: blur(8px);
          border: 1px solid rgba(255,255,255,.5);
          box-shadow: 0 10px 30px rgba(2, 6, 23, 0.12);
        }
        .lang select {
          appearance: none;
          border: none;
          background: transparent;
          font-weight: 600;
          padding: 6px 4px 6px 2px;
          outline: none;
          color: inherit;
          cursor: pointer;
        }
        .lang select:focus-visible {
          box-shadow: var(--ring);
          border-radius: 8px;
        }
        .langLabel { opacity: .75 }

        .searchRow {
          max-width: 1100px;
          margin: 0 auto;
          position: relative;
          z-index: 1000;
        }
        .searchBox {
          position: relative;
          display: grid;
          grid-template-columns: 28px 1fr auto;
          align-items: center;
          gap: 10px;
          border-radius: 16px;
          background: var(--panel-strong);
          backdrop-filter: blur(10px);
          border: 1px solid rgba(255,255,255,.65);
          padding: 10px;
          box-shadow:
            0 10px 25px rgba(2, 6, 23, 0.1),
            0 1px 0 rgba(255,255,255,.6) inset;
          overflow: visible;
          z-index: 1000; 
        }
        .searchIcon {
          width: 36px; height: 36px;
          display: grid; place-items: center;
          color: #64748b;
        }
        .searchInput {
          width: 100%;
          padding: 12px 10px;
          border-radius: 12px;
          border: 0;
          background: transparent;
          outline: none;
          font-size: 16px;
        }
        .searchInput::placeholder { color: #94a3b8; }

        .cta {
          position: relative;
          min-width: 132px;
          padding: 12px 18px;
          font-weight: 700;
          border-radius: 12px;
          border: 0;
          color: white;
          cursor: pointer;
          background: linear-gradient(120deg, #111827, #0f172a);
          box-shadow: 0 8px 22px rgba(2, 6, 23, .35);
          transition: transform .06s ease, box-shadow .2s ease;
          overflow: hidden;
          isolation: isolate;
        }
        .cta::before {
          content: "";
          position: absolute; inset: -1px;
          background: linear-gradient(90deg, #60a5fa, #22c55e, #a78bfa, #60a5fa);
          z-index: -1;
          border-radius: 14px;
          opacity: .8;
          filter: blur(18px);
          transform: translateY(6px);
        }
        .cta:hover { transform: translateY(-1px); }
        .cta:active { transform: translateY(0); filter: saturate(1.1); }
        .cta:disabled { opacity: .75; cursor: progress; }

        .spinner {
          width: 18px; height: 18px;
          border: 2px solid rgba(255,255,255,.45);
          border-top-color: white;
          border-radius: 50%;
          display: inline-block;
          animation: spin .8s linear infinite;
        }
        @keyframes spin { to { transform: rotate(360deg); } }

        .suggestions {
          position: absolute;
          top: calc(100% + 10px);
          left: 0; right: 0;
          background: var(--panel-strong);
          backdrop-filter: blur(8px);
          border: 1px solid rgba(255,255,255,.65);
          border-radius: 16px;
          overflow: hidden;
          box-shadow: 0 25px 50px rgba(2, 6, 23, 0.22);
          z-index: 2000;
        }
        .suggestion {
          display: grid;
          grid-template-columns: 22px 1fr auto;
          gap: 10px;
          align-items: center;
          padding: 12px 14px;
          cursor: pointer;
          transition: background .12s ease;
        }
        .suggestion:hover,
        .suggestion.isActive { background: rgba(15, 23, 42, .06); }
        .sugIcon {
          width: 14px; height: 14px; border-radius: 4px;
          background: #e5e7eb;
        }
        .coords {
          font-size: 12px; opacity: .6;
          white-space: nowrap;
        }
        .sugAddress { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

        .toast {
          max-width: 1100px;
          margin: 12px auto 0;
          padding: 12px 14px;
          border-radius: 14px;
          backdrop-filter: blur(8px);
          border: 1px solid rgba(255, 0, 0, .15);
          background: rgba(255, 0, 0, .06);
          color: #7f1d1d;
        }
        .toast strong { margin-right: 6px; }

        .card {
          max-width: 1100px;
          margin: 14px auto 0;
          padding: 16px;
          border-radius: 16px;
          background: var(--accentBg, var(--panel-strong));
          border: 1px solid rgba(255,255,255,.65);
          box-shadow:
            0 20px 45px rgba(2, 6, 23, .15),
            0 1px 0 rgba(255,255,255,.6) inset;
          position: relative;
        }
        .card::after {
          content: "";
          position: absolute; inset: -2px;
          border-radius: 18px;
          background: radial-gradient(60% 120% at 0 0, var(--accent, #60a5fa), transparent 60%);
          opacity: .25;
          pointer-events: none;
          z-index: -1;
        }
        .resultHead {
          display: flex; align-items: center; gap: 10px; margin-bottom: 6px;
        }
        .dot {
          width: 10px; height: 10px; border-radius: 50%;
          background: var(--accent, #60a5fa);
          box-shadow: 0 0 0 2px rgba(255,255,255,.9) inset, 0 0 0 4px rgba(0,0,0,.06);
        }
        .utility { margin-left: auto; font-size: 12px; opacity: .7; }
        .muted { margin: 6px 0 10px; font-size: 14px; color: var(--muted); }
        .links { display: flex; gap: 14px; flex-wrap: wrap; }
        .link {
          color: #0f766e; font-weight: 700; text-decoration: none; position: relative;
        }
        .link::after {
          content: ""; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px;
          background: currentColor; transform: scaleX(.15); transform-origin: left; transition: transform .18s ease;
        }
        .link:hover::after { transform: scaleX(1); }

        .mapWrap { max-width: 1100px; margin: 16px auto 0; }
        .legend {
          display: flex; gap: 12px; margin-top: 10px; align-items: center; flex-wrap: wrap; font-size: 12px;
        }
        .chip {
          display: inline-flex; align-items: center; gap: 8px;
          padding: 6px 10px;
          border-radius: 999px;
          background: var(--panel);
          border: 1px solid rgba(255,255,255,.6);
          backdrop-filter: blur(8px);
        }
        .chipDot {
          width: 12px; height: 12px; border-radius: 50%;
          border: 2px solid #fff; box-shadow: 0 0 0 1px rgba(0,0,0,.1) inset;
        }
      `}</style>
    </div>
  );
}