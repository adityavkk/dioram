import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BaseEdge, EdgeLabelRenderer, getBezierPath, type EdgeProps } from "@xyflow/react";
import { clamp, easeInOut, lerpPoint, type Point } from "../../../src/core/geom";
import { flightProgress, type Flight } from "./packets";
import { usePlaybackValue } from "./playback";
import { useMotionPreferences } from "./motion-preferences";

const NO_FLIGHTS: Flight[] = [];
function along(points: Point[], fraction: number): Point {
  const index = clamp(fraction, 0, 1) * (points.length - 1);
  const low = Math.floor(index);
  return lerpPoint(points[low]!, points[Math.min(low + 1, points.length - 1)]!, index - low);
}

export const TraceEdge = memo(function TraceEdge(props: EdgeProps) {
  const [path, x, y] = getBezierPath(props);
  const wire = useRef<SVGPathElement>(null);
  const [geometry, setGeometry] = useState<{ path: string; points: Point[] } | null>(null);
  const flights = usePlaybackValue((v) => v.motion.flights?.[props.id] ?? NO_FLIGHTS, NO_FLIGHTS);
  const t = usePlaybackValue((v) => v.motion.flights?.[props.id] ? v.frame.t : 0, 0);
  const { style, reduced } = useMotionPreferences();
  const rich = style === "rich" && !reduced;
  const active = flights.length > 0;
  useLayoutEffect(() => {
    const line = wire.current;
    if (!line) return;
    const length = line.getTotalLength();
    // Sample the actual native path only when geometry changes, not every tick.
    const points = Array.from({ length: 161 }, (_, i) => {
      const p = line.getPointAtLength(length * i / 160);
      return { x: p.x, y: p.y };
    });
    setGeometry({ path, points });
  }, [path]);
  const points = geometry?.path === path ? geometry.points : null;
  const labelTransform = useMemo(() => {
    if (!points) return `translate(-50%, -100%) translate(${x}px, ${y - 24}px)`;
    const distance = (point: Point) => (point.x - x) ** 2 + (point.y - y) ** 2;
    const nearest = points.reduce((best, point, i) => distance(point) < distance(points[best]!) ? i : best, 0);
    const a = points[Math.max(0, nearest - 1)]!, b = points[Math.min(points.length - 1, nearest + 1)]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    let nx = (b.y - a.y) / length, ny = -(b.x - a.x) / length;
    if (Math.abs(nx) < 1e-6) nx = 0;
    if (Math.abs(ny) < 1e-6) ny = 0;
    if (ny > 0 || (ny === 0 && nx < 0)) { nx = -nx; ny = -ny; }
    // Anchor the whole label outside the local tangent, not over the wire.
    const ax = nx === 0 ? -50 : nx > 0 ? 0 : -100;
    const ay = ny === 0 ? -50 : ny > 0 ? 0 : -100;
    return `translate(${ax}%, ${ay}%) translate(${x + nx * 24}px, ${y + ny * 24}px)`;
  }, [points, x, y]);
  return <>
    <BaseEdge id={props.id} path={path} markerEnd={props.markerEnd} style={{ stroke: active ? "var(--dio-accent)" : "var(--dio-edge)", strokeWidth: active ? 2.5 : 1.5 }} />
    <path ref={wire} d={path} fill="none" stroke="none" />
    {rich && active && <path className="active-wire" d={path} fill="none" stroke="var(--dio-accent)" strokeWidth="7" opacity="0.08" />}
    <EdgeLabelRenderer><svg className="packet-layer" width="1" height="1" aria-hidden="true">
    {!reduced && points && flights.map((flight) => {
      const progress = flightProgress(flight, t);
      if (progress === null) return null;
      const eased = easeInOut(progress);
      const distance = flight.direction === "forward" ? eased : 1 - eased;
      const head = along(points, distance);
      const before = along(points, distance - 0.005);
      const after = along(points, distance + 0.005);
      const length = Math.hypot(after.x - before.x, after.y - before.y) || 1;
      // Replies use a small parallel offset so opposing packets remain legible.
      const lane = flight.direction === "reverse" ? 6 : -3;
      const dx = -(after.y - before.y) / length * lane;
      const dy = (after.x - before.x) / length * lane;
      return <g key={flight.id} data-packet={props.id} data-flight={flight.id} data-order={flight.label} data-direction={flight.direction} data-tone={flight.kind} aria-hidden="true">
        {rich && [1, 2, 3, 4].map((lag) => {
          const tail = along(points, distance - (flight.direction === "forward" ? 1 : -1) * lag * 0.018);
          return <circle key={lag} className="packet-tail" cx={tail.x + dx} cy={tail.y + dy} r={3.3 - lag * 0.45} opacity={(5 - lag) * 0.14} />;
        })}
        <g className="packet-head" data-progress={progress.toFixed(6)} transform={`translate(${head.x + dx}, ${head.y + dy})`}>
          {rich && <circle className="packet-halo" r="12" opacity="0.13" />}
          {flight.kind === "ack" || flight.kind === "reject" ? <rect x="-9" y="-8" width="18" height="16" rx="4" /> : <circle r={rich ? 8 : 5} />}
          {rich && <text y="3.5" textAnchor="middle">{flight.kind === "reject" ? `${flight.label}×` : flight.label}</text>}
        </g>
      </g>;
    })}
    </svg>{props.label && <span className={`edge-label nodrag nopan${active ? " edge-active" : ""}`} style={{ transform: labelTransform }}>{props.label}</span>}</EdgeLabelRenderer>
  </>;
});
