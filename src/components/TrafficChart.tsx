import { useEffect, useMemo, useRef, useState } from "react";
import type { SiteAnalyticsDay } from "../lib/api";

function dayParts(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return { y, m, d, key: iso.slice(0, 10) };
}

function asLocalDate(iso: string) {
  const { y, m, d } = dayParts(iso);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatTrafficDay(iso: string) {
  return asLocalDate(iso).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function shortDayLabel(iso: string) {
  return asLocalDate(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function niceMax(value: number) {
  if (value <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(value)));
  return Math.ceil(value / exp) * exp;
}

function seriesPoints(values: number[], width: number, height: number, padX: number, padTop: number, padBottom: number, max: number) {
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;
  const n = Math.max(values.length - 1, 1);
  return values.map((v, i) => {
    const x = padX + (i / n) * innerW;
    const y = padTop + innerH - (v / max) * innerH;
    return { x, y };
  });
}

function polyline(points: { x: number; y: number }[]) {
  return points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
}

function xAt(index: number, count: number, width: number, padX: number) {
  const n = Math.max(count - 1, 1);
  return padX + (index / n) * (width - padX * 2);
}

export function TrafficChart({ days }: { days: SiteAnalyticsDay[] }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<number | null>(null);
  const height = 280;
  const padX = 52;
  const padTop = 28;
  const padBottom = width < 560 ? 52 : 40;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const apply = () => setWidth(Math.max(320, Math.round(el.clientWidth)));
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const uniques = days.map((d) => d.uniqueVisitors);
  const views = days.map((d) => d.pageViews);
  const accounts = days.map((d) => d.newAccounts);
  const leftMax = niceMax(Math.max(...uniques, ...accounts, 0));
  const rightMax = niceMax(Math.max(...views, 0));

  const uniquePts = seriesPoints(uniques, width, height, padX, padTop, padBottom, leftMax);
  const accountPts = seriesPoints(accounts, width, height, padX, padTop, padBottom, leftMax);
  const viewPts = seriesPoints(views, width, height, padX, padTop, padBottom, rightMax);

  const innerW = width - padX * 2;
  const tickEvery = useMemo(() => {
    const maxLabels = Math.max(2, Math.floor(innerW / 90));
    return Math.max(1, Math.ceil(days.length / maxLabels));
  }, [days.length, innerW]);

  const rotateTicks = width < 560;
  const ticks = [0, 0.5, 1];

  function indexFromClientX(clientX: number) {
    const el = wrapRef.current;
    if (!el || days.length === 0) return 0;
    const rect = el.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(rect.width, 1)) * width;
    const t = (x - padX) / Math.max(innerW, 1);
    return Math.round(Math.min(1, Math.max(0, t)) * Math.max(days.length - 1, 0));
  }

  const hoverDay = hover != null ? days[hover] : null;
  const hoverX = hover != null ? xAt(hover, days.length, width, padX) : null;

  return (
    <div
      className="traffic-chart"
      ref={wrapRef}
      onMouseLeave={() => setHover(null)}
      onMouseMove={(e) => setHover(indexFromClientX(e.clientX))}
      onTouchStart={(e) => setHover(indexFromClientX(e.touches[0].clientX))}
      onTouchMove={(e) => setHover(indexFromClientX(e.touches[0].clientX))}
    >
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Visits, page views, and new accounts">
        <text x={padX} y={14} className="traffic-axis-title unique">
          Visitors / accounts
        </text>
        <text x={width - padX} y={14} className="traffic-axis-title views" textAnchor="end">
          Page views
        </text>
        {ticks.map((t) => {
          const y = padTop + (1 - t) * (height - padTop - padBottom);
          return (
            <g key={t}>
              <line x1={padX} x2={width - padX} y1={y} y2={y} className="traffic-grid" />
              <text x={8} y={y + 4} className="traffic-axis unique">
                {Math.round(leftMax * t)}
              </text>
              <text x={width - 8} y={y + 4} className="traffic-axis views traffic-axis-right">
                {Math.round(rightMax * t)}
              </text>
            </g>
          );
        })}
        <polyline points={polyline(viewPts)} fill="none" stroke="#397580" strokeWidth="2.5" />
        <polyline points={polyline(uniquePts)} fill="none" stroke="#28704c" strokeWidth="2.5" />
        <polyline points={polyline(accountPts)} fill="none" stroke="#98771d" strokeWidth="1.75" strokeDasharray="5 4" />
        {days.map((d, i) => {
          if (i !== 0 && i !== days.length - 1 && i % tickEvery !== 0) return null;
          const x = xAt(i, days.length, width, padX);
          return (
            <text
              key={d.date + i}
              x={x}
              y={height - (rotateTicks ? 18 : 12)}
              className="traffic-tick"
              textAnchor={rotateTicks ? "end" : "middle"}
              transform={rotateTicks ? `rotate(-35 ${x} ${height - 18})` : undefined}
            >
              {shortDayLabel(d.date)}
            </text>
          );
        })}
        {hoverX != null && hoverDay && (
          <g>
            <line x1={hoverX} x2={hoverX} y1={padTop} y2={height - padBottom} className="traffic-guide" />
            <circle cx={hoverX} cy={uniquePts[hover!].y} r="4" fill="#28704c" />
            <circle cx={hoverX} cy={viewPts[hover!].y} r="4" fill="#397580" />
            <circle cx={hoverX} cy={accountPts[hover!].y} r="3.5" fill="#98771d" />
          </g>
        )}
      </svg>
      {hoverDay && hoverX != null && (
        <div
          className="traffic-tooltip"
          style={{ left: Math.min(Math.max(hoverX, 96), width - 96) }}
        >
          <strong>{formatTrafficDay(hoverDay.date)}</strong>
          <span>
            <i className="swatch unique" /> Unique visitors <b>{hoverDay.uniqueVisitors}</b>
          </span>
          <span>
            <i className="swatch views" /> Page views <b>{hoverDay.pageViews}</b>
          </span>
          <span>
            <i className="swatch accounts" /> New accounts <b>{hoverDay.newAccounts}</b>
          </span>
        </div>
      )}
      <ul className="traffic-legend">
        <li>
          <span className="swatch unique" /> Unique visitors
        </li>
        <li>
          <span className="swatch views" /> Page views
        </li>
        <li>
          <span className="swatch accounts" /> New accounts
        </li>
      </ul>
    </div>
  );
}
