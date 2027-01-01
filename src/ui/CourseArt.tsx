// The schematic strip at the top of each card of the Courses page: one small drawing per course, no text inside.
// At rest each drawing is complete; hovering or focusing the card builds it once (courseArt.css). Decorative only.
import type { CSSProperties, ReactNode } from 'react'
import type { CourseId } from '../core/courses'
import './courseArt.css'

/** Where a point of Data Mining starts before it joins its group. */
const from = (dx: number, dy: number) => ({ '--dx': `${dx}px`, '--dy': `${dy}px` }) as CSSProperties
const order = (i: number) => ({ '--i': i }) as CSSProperties

/** DBMS: two tables joined by a key line. */
function Tables() {
  const table = (x: number) => (
    <g>
      <rect className="ca-box" x={x} y={6} width={68} height={48} rx={4} />
      <path className="ca-head" d={`M${x} 18V10a4 4 0 0 1 4-4h60a4 4 0 0 1 4 4v8z`} />
      <path className="ca-line" d={`M${x} 18h68M${x} 30h68M${x} 42h68M${x + 22} 18v36`} />
    </g>
  )
  return (
    <>
      {table(42)}
      {table(170)}
      <rect className="ca-key" x={65} y={32} width={43} height={8} rx={2} />
      <rect className="ca-key" x={173} y={20} width={17} height={8} rx={2} />
      <path className="ca-accent ca-join" pathLength={1} d="M110 36H140V24H170" />
      <circle className="ca-dot" cx={110} cy={36} r={3} />
      <circle className="ca-dot ca-join-end" cx={170} cy={24} r={3} />
    </>
  )
}

/** Data Mining: scattered points gathered in two groups on axes. */
function Clusters() {
  const first: [number, number, number, number][] = [[82, 33, 26, -17], [92, 27, 34, 13], [96, 39, -10, -22], [85, 43, 44, 2], [103, 31, 18, 18], [91, 35, -20, 6]]
  const second: [number, number, number, number][] = [[157, 16, -40, 22], [168, 12, 20, 30], [172, 23, -52, 4], [160, 26, 24, 16], [180, 17, -18, 28], [167, 19, 30, -2]]
  return (
    <>
      <path className="ca-line" d="M62 5v47h138M59 9l3-5 3 5M196 49l5 3-5 3" />
      <ellipse className="ca-group" cx={92} cy={35} rx={21} ry={14} />
      <ellipse className="ca-group" cx={168} cy={19} rx={21} ry={13} />
      {first.map(([cx, cy, dx, dy]) => (
        <circle key={`${cx}-${cy}`} className="ca-dot ca-point" cx={cx} cy={cy} r={2.8} style={from(dx, dy)} />
      ))}
      {second.map(([cx, cy, dx, dy]) => (
        <circle key={`${cx}-${cy}`} className="ca-ring ca-point" cx={cx} cy={cy} r={2.6} style={from(dx, dy)} />
      ))}
    </>
  )
}

/** BPM: start, task, gateway with two branches, end. */
function Process() {
  const arrow = (x: number, y: number) => <path className="ca-tip" d={`M${x} ${y}l-6-3.2v6.4z`} />
  return (
    <>
      <circle className="ca-box" cx={34} cy={30} r={8} />
      <path className="ca-line" d="M42 30h20M108 30h18M135 21V12h15M135 39v9h15M180 12h10v36h-10M190 30h10" />
      <rect className="ca-box" x={62} y={19} width={46} height={22} rx={5} />
      <path className="ca-box" d="M135 21l9 9-9 9-9-9z" />
      <path className="ca-line" d="M131.5 26.5l7 7M138.5 26.5l-7 7" />
      <rect className="ca-box" x={150} y={4} width={30} height={16} rx={4} />
      <rect className="ca-box" x={150} y={40} width={30} height={16} rx={4} />
      {arrow(62, 30)}
      {arrow(126, 30)}
      {arrow(150, 12)}
      {arrow(150, 48)}
      {arrow(200, 30)}
      <circle className="ca-end" cx={209} cy={30} r={8} />
      <circle className="ca-dot ca-token" cx={209} cy={30} r={3.6} />
    </>
  )
}

/** Data Governance: one owner above three data sets, each with a check mark. */
function Owner() {
  return (
    <>
      <circle className="ca-owner" cx={120} cy={8} r={5} />
      <path className="ca-owner" d="M110 23c0-6 4.5-8.5 10-8.5s10 2.500 10 8.500z" />
      <path className="ca-line" d="M120 23v10M62 33v-5h116v5" />
      {[62, 120, 178].map((x, i) => (
        <g key={x}>
          <path className="ca-box" d={`M${x - 17} 37v15c0 2.5 7.6 4.5 17 4.5s17-2 17-4.5V37`} />
          <ellipse className="ca-box" cx={x} cy={37} rx={17} ry={4.5} />
          <path className="ca-accent ca-check" pathLength={1} d={`M${x - 6} 47.5l4.5 4.5 8-8`} style={order(i)} />
        </g>
      ))}
    </>
  )
}

/** BI: three files, a warehouse, a bar chart. */
function Warehouse() {
  return (
    <>
      {[3, 22, 41].map((y) => (
        <g key={y}>
          <path className="ca-box" d={`M36 ${y}h10l6 6v10H36z`} />
          <path className="ca-line" d={`M46 ${y}v6h6M40 ${y + 9}h8M40 ${y + 12.5}h8`} />
        </g>
      ))}
      <path className="ca-line" d="M52 11h20l18 19M52 30h40M52 49h20l18-19M136 30h28" />
      <path className="ca-tip" d="M98 30l-7-3.5v7zM170 30l-7-3.5v7z" />
      <path className="ca-box" d="M98 14v32c0 3.3 7.2 6 16 6s16-2.7 16-6V14" />
      <ellipse className="ca-box" cx={114} cy={14} rx={16} ry={6} />
      <path className="ca-line" d="M98 25c0 3.3 7.2 6 16 6s16-2.7 16-6" />
      {[36, 29, 20, 11].map((y, i) => (
        <rect key={y} className="ca-bar" x={179 + i * 11} y={y} width={7} height={52 - y} rx={1.5} style={order(i)} />
      ))}
      <path className="ca-line" d="M174 52.5h48" />
    </>
  )
}

/** The drawing and its left edge and width in the 60 units of height: cut close, so it stays centred and large. */
const ART: Record<CourseId, [() => ReactNode, number, number]> = {
  dbms: [Tables, 40, 200],
  dm: [Clusters, 50, 160],
  bpm: [Process, 23, 198],
  dg: [Owner, 40, 160],
  bi: [Warehouse, 33, 192],
}

export function CourseArt({ id }: { id: CourseId }) {
  const [Art, x, width] = ART[id]
  return (
    <svg className={`ca-art ca-${id}`} viewBox={`${x} 0 ${width} 60`} aria-hidden="true" focusable="false" data-testid="course-art">
      <Art />
    </svg>
  )
}
