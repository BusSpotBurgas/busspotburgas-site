/** Рисувана карта с коли по улиците – за екраните към „София на живо“. */
const ROADS = ["M-10 118 C70 96 120 128 190 92 S320 44 400 62", "M60 -10 C78 50 66 110 104 190", "M286 -10 C262 48 300 104 268 190"];
const CARS = [
  { n: "280", c: "#BE1E2D", road: 0, s: 15, d: -4 },
  { n: "5", c: "#F7941D", road: 1, s: 12, d: -5, dark: true },
  { n: "9", c: "#1C7FB6", road: 2, s: 13, d: -8 },
  { n: "20", c: "#F7941D", road: 0, s: 15, d: -11, dark: true },
];

export function LiveMapArt() {
  return (
    <svg viewBox="0 0 380 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="live-art block h-44 w-full">
      <rect width="380" height="180" fill="var(--la-land)" />
      <path d="M120 -10 h110 v64 l-52 26 -66-18z M296 118 l94-22 v94 h-110z" fill="var(--la-park)" />
      <path d="M-10 34 C70 22 104 58 176 32 S300 -4 390 14" fill="none" stroke="var(--la-water)" strokeWidth="6" />
      <g fill="none" stroke="var(--la-road)" strokeLinecap="round">
        <path d="M-10 160 L390 130 M176 -10 L200 190 M-10 78 L390 172" strokeWidth="3" />
        {ROADS.map((d) => <path key={d} d={d} strokeWidth="8" />)}
      </g>
      {CARS.map((v) => (
        <g key={v.n} className="live-car" style={{ offsetPath: `path("${ROADS[v.road]}")`, animationDuration: `${v.s}s`, animationDelay: `${v.d}s` }}>
          <rect x="-23" y="-13" width="46" height="26" rx="9" fill={v.c} stroke="#fff" strokeWidth="2" />
          <text textAnchor="middle" y="5.5" fontSize="15" fontWeight="700" fill={v.dark ? "#1b1204" : "#fff"}>{v.n}</text>
        </g>
      ))}
    </svg>
  );
}
