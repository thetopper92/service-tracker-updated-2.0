import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icon";
import { fmtN } from "../formatters";

const isPortrait = () => window.innerHeight > window.innerWidth;

// Wraps every chart. Adds a "Landscape view" button that opens the chart full screen,
// turned sideways on a phone held upright so the chart gets the whole screen width.
export default function ChartBox({ small, wide, children }) {
  const [open, setOpen] = useState(false);
  const [rotate, setRotate] = useState(false);
  const [title, setTitle] = useState("");
  const boxRef = useRef(null);
  const fullRef = useRef(null);

  const show = () => {
    // use the heading just above this chart as the title
    const heads = [...(boxRef.current?.closest(".panel, .section-body")?.querySelectorAll("h3") || [])]
      .filter((h) => h.compareDocumentPosition(boxRef.current) & Node.DOCUMENT_POSITION_FOLLOWING);
    setTitle(heads.length ? heads[heads.length - 1].textContent : "");
    setRotate(isPortrait());
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const el = fullRef.current;
    let wentFull = false;
    const update = () => setRotate(isPortrait());
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    const onFs = () => { if (wentFull && !document.fullscreenElement) setOpen(false); };
    // On a phone held upright: go full screen and turn the screen itself when the phone allows it
    if (isPortrait() && el?.requestFullscreen && screen.orientation?.lock) {
      el.requestFullscreen().then(() => { wentFull = true; return screen.orientation.lock("landscape"); }).catch(() => {}).finally(update);
    }
    window.addEventListener("resize", update);
    document.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFs);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("resize", update);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFs);
      document.body.style.overflow = "";
      try { screen.orientation?.unlock?.(); } catch { /* ignore */ }
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, [open]);

  return (
    <div className="chart-box" ref={boxRef}>
      <button type="button" className="chart-expand" onClick={show} aria-label="Open this graph in landscape view">
        <Icon name="rotate" size={14} /> Landscape view
      </button>
      {open ? <div className={`chart ${small ? "small" : ""} chart-placeholder`}>Open in landscape view</div> : (
        <div className={wide ? "chart-scroll" : ""}>
          <div className={`chart ${small ? "small" : ""}`}>{children}</div>
        </div>
      )}
      {open && createPortal(
        <div className={`chart-full ${rotate ? "rotate" : ""}`} ref={fullRef}>
          <div className="chart-full-inner">
            <div className="chart-full-head">
              <b>{title}</b>
              <button type="button" className="btn sm ghost" onClick={() => setOpen(false)}><Icon name="x" size={16} /> Close</button>
            </div>
            <div className="chart-full-body">{children}</div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

// One plain sentence above a chart that says what it shows
export function Glance({ children }) {
  return <p className="easy-line glance">{children}</p>;
}

// The real number written inside each bar (sideways so it always fits); above the bar when the bar is too short
export function BarNumber({ x, y, width, height, value, dark }) {
  if (!value) return null;
  const text = fmtN(value);
  const h = Math.abs(height);
  const top = height >= 0 ? y : y + height;
  const cx = x + width / 2;
  if (h >= text.length * 7 + 10 && width >= 13) {
    return <text x={cx} y={top + 6} transform={`rotate(-90 ${cx} ${top + 6})`} textAnchor="end" dominantBaseline="central" fill="#fff" fontSize={11} fontWeight={700}>{text}</text>;
  }
  if (width < 9) return null;
  return <text x={cx} y={top - 5} textAnchor="middle" fill={dark ? "#cbd5e1" : "#334155"} fontSize={10} fontWeight={700}>{text}</text>;
}
