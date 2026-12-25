import type { ReactNode } from "react";
import { FLAT, folds, unrolled, type PaperModel, type Pt } from "@/lib/paper-models";
import { boxColor, Front, Lid, Rear, Roof, Side, Tyre, outline, type Look } from "./PaperParts";

/** 1:72 – мерната единица на моделистите. 1 метър = 13,889 мм */
export const K = 1000 / 72;
const PAGE = { w: 277, h: 190 };
const TAB = 4.5;
const cut = { fill: "none", stroke: "#111", strokeWidth: 0.25 } as const;
const fold = { stroke: "#fff", strokeWidth: 0.35 } as const;

type P = [number, number];
const pts = (l: P[]) => l.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");

/** Клапа за лепене по отсечката a→b, навън вляво от посоката ѝ */
function Tab({ a, b, n, depth = TAB }: { a: P; b: P; n: string; depth?: number }) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (L < 8.5) return null; // късите скосявания остават без клапа, иначе застъпват страната
  const u: P = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  const o: P = [u[1], -u[0]];
  const s = Math.min(depth, L / 3);
  const at = (t: number, d: number): P => [a[0] + u[0] * t + o[0] * d, a[1] + u[1] * t + o[1] * d];
  const mid = at(L / 2, depth * 0.55);
  return (
    <g>
      <polygon points={pts([a, at(s, depth), at(L - s, depth), b])} fill="#e9ecee" stroke="#111" strokeWidth={0.25} />
      <path d={`M${a}L${b}`} stroke="#111" strokeWidth={0.2} strokeDasharray="1.4 0.9" />
      <text x={mid[0]} y={mid[1]} fontSize={2.6} textAnchor="middle" dominantBaseline="central" fill="#6b757c" fontFamily="Arial, sans-serif">{n}</text>
    </g>
  );
}
/** Линия на сгъване върху цветна част: бяла и черна, да се вижда навсякъде */
const Fold = ({ a, b }: { a: P; b: P }) => (
  <g>
    <path d={`M${a}L${b}`} stroke="#000" strokeOpacity={0.55} strokeWidth={0.35} />
    <path d={`M${a}L${b}`} {...fold} strokeDasharray="1.4 0.9" />
  </g>
);

export function Sheet({ title, n, of, children, bg }: { title: string; n: number; of: number; children: ReactNode; bg: boolean }) {
  return (
    <svg viewBox={`0 0 ${PAGE.w} ${PAGE.h}`} className="paper-sheet block w-full bg-white" role="img" aria-label={`${title}, ${bg ? "лист" : "sheet"} ${n}/${of}`}>
      <text x={0} y={4.4} fontSize={4.4} fontWeight="700" fill="#111" fontFamily="Arial, sans-serif">{title}</text>
      <text x={PAGE.w} y={4.2} fontSize={3} textAnchor="end" fill="#444" fontFamily="Arial, sans-serif">busspotburgas.netlify.app · 1:72 · {bg ? "лист" : "sheet"} {n}/{of}</text>
      {children}
    </svg>
  );
}

/** Проверка на мащаба: 50 мм */
const Ruler = ({ x, y, bg }: { x: number; y: number; bg: boolean }) => (
  <g stroke="#111" strokeWidth={0.25} fontFamily="Arial, sans-serif">
    <path d={`M${x} ${y}h50${Array.from({ length: 6 }, (_, i) => `M${x + i * 10} ${y - 1.6}v3.2`).join("")}`} />
    <text x={x + 52} y={y + 1} fontSize={2.8} stroke="none" fill="#111">{bg ? "Измери: трябва да е точно 5 см" : "Measure: must be exactly 5 cm"}</text>
  </g>
);
const Legend = ({ x, y, bg }: { x: number; y: number; bg: boolean }) => (
  <g fontSize={2.8} fill="#111" fontFamily="Arial, sans-serif">
    <path d={`M${x} ${y}h9`} stroke="#111" strokeWidth={0.3} /><text x={x + 11} y={y + 1}>{bg ? "режи" : "cut"}</text>
    <path d={`M${x + 24} ${y}h9`} stroke="#111" strokeWidth={0.3} strokeDasharray="1.4 0.9" /><text x={x + 35} y={y + 1}>{bg ? "сгъни назад" : "fold back"}</text>
    <rect x={x + 57} y={y - 1.6} width={6} height={3.2} fill="#e9ecee" stroke="#111" strokeWidth={0.2} /><text x={x + 65} y={y + 1}>{bg ? "намажи с лепило" : "glue"}</text>
  </g>
);

/** Каросерията: таван в средата, двете страни, под, предница и задница – едно цяло */
export function BodyNet({ look, part, bg }: { look: Look; part: number; bg: boolean }) {
  const { m } = look;
  const first = part === 0;
  const last = part === m.parts.length - 1;
  const [a, b] = m.parts[part];
  const front: Pt[] = first ? m.front : FLAT(m.H, m.floor);
  const rear: Pt[] = last ? m.rear : FLAT(m.H, m.floor);
  const w = m.W * K;
  const h = (m.H - m.floor) * K;
  const fl = unrolled(front) * K;
  const rl = unrolled(rear) * K;
  const total = rl + (b - a - front[0][0] - rear[0][0]) * K + fl;
  const roofL = total - rl - fl;
  const ox = (PAGE.w - total) / 2 + rl; // лявият край на покрива
  const top = 10.5; // горният ръб на лявата страна (подът ѝ е горе)
  const yr = top + h; // покривът започва тук
  const xEnd = ox + roofL;
  // x от носа → място по листа (носът е надясно)
  const X = (x: number) => xEnd - (x - a - front[0][0]) * K;
  const side = outline(m, part);
  const right = side.map(([x, z]) => [X(x), yr + w + (m.H - z) * K] as P);
  const left = side.map(([x, z]) => [X(x), yr - (m.H - z) * K] as P);
  const f0 = a + front[front.length - 1][0];
  const r0 = b - rear[rear.length - 1][0];
  const yFloor = yr + w + h;
  const strips = [
    { list: folds(front), dir: 1, x: xEnd },
    { list: folds(rear), dir: -1, x: ox },
  ];
  const label = (s: string) => `${part ? "2" : ""}${s}`;
  return (
    <g>
      {/* клапите са отдолу, частите ги покриват */}
      {strips.map(({ list, dir, x }, s) =>
        list.map((f, i) => {
          const p = x + dir * f.v0 * K;
          const q = x + dir * f.v1 * K;
          return (
            <g key={`${s}-${i}`}>
              {dir > 0 ? <Tab a={[p, yr]} b={[q, yr]} n={label("А")} /> : <Tab a={[q, yr]} b={[p, yr]} n={label("А")} />}
              {dir > 0 ? <Tab a={[q, yr + w]} b={[p, yr + w]} n={label("Б")} /> : <Tab a={[p, yr + w]} b={[q, yr + w]} n={label("Б")} />}
            </g>
          );
        })
      )}
      <Tab a={[X(f0), yFloor + w]} b={[X(r0), yFloor + w]} n={label("В")} />
      <Tab a={[X(f0), yFloor]} b={[X(f0), yFloor + w]} n={label("Г")} />
      <Tab a={[X(r0), yFloor + w]} b={[X(r0), yFloor]} n={label("Д")} />

      <g transform={`translate(${ox} ${yr}) scale(${K})`}><Roof look={look} part={part} /></g>
      <g transform={`translate(${X(b)} ${yr + w}) scale(${K})`}><Side look={look} part={part} right /></g>
      <g transform={`rotate(180 ${X(a)} ${yr}) translate(${X(a)} ${yr}) scale(${K})`}><Side look={look} part={part} right={false} /></g>
      {/* предница: върхът ѝ е при покрива */}
      <g transform={`translate(${xEnd} ${yr + w}) rotate(-90) scale(${K})`}>{first ? <Front look={look} /> : <Bulkhead look={look} />}</g>
      <g transform={`translate(${ox} ${yr}) rotate(90) scale(${K})`}>{last ? <Rear look={look} /> : <Bulkhead look={look} />}</g>
      {/* подът */}
      <rect x={X(r0)} y={yFloor} width={X(f0) - X(r0)} height={w} fill="#3b4349" />
      <text x={(X(r0) + X(f0)) / 2} y={yFloor + w / 2 + 1} fontSize={3.4} textAnchor="middle" fill="#aab4ba" fontFamily="Arial, sans-serif">{m.name} · {look.plate}</text>
      {m.axles.filter((x) => x > a && x < b).map((x) => <rect key={x} x={X(x) - 0.9} y={yFloor + 3} width={1.8} height={w - 6} fill="#20262a" />)}

      {/* места за кутиите върху покрива */}
      {m.boxes.map((box, i) => box.x0 >= a && box.x1 <= b && (
        <g key={i}>
          <rect x={X(box.x1)} y={yr + (w - box.w * K) / 2} width={(box.x1 - box.x0) * K} height={box.w * K} fill="none" stroke="#000" strokeOpacity={0.6} strokeWidth={0.25} strokeDasharray="0.6 0.8" />
          <text x={X((box.x0 + box.x1) / 2)} y={yr + w / 2 + 1.2} fontSize={4} textAnchor="middle" fill="#000" fillOpacity={0.55} fontFamily="Arial, sans-serif">{i + 1}</text>
        </g>
      ))}

      {/* сгъвки */}
      <Fold a={[ox, yr]} b={[xEnd, yr]} />
      <Fold a={[ox, yr + w]} b={[xEnd, yr + w]} />
      <Fold a={[X(r0), yFloor]} b={[X(f0), yFloor]} />
      {strips.map(({ list, dir, x }, s) => list.map((f, i) => <Fold key={`${s}${i}`} a={[x + dir * f.v0 * K, yr]} b={[x + dir * f.v0 * K, yr + w]} />))}
      {/* рязане */}
      <polyline points={pts(right)} {...cut} />
      <polyline points={pts(left)} {...cut} />
      <path d={`M${xEnd + fl} ${yr}V${yr + w}M${ox - rl} ${yr}V${yr + w}`} {...cut} />
      <Legend x={0} y={PAGE.h - 2} bg={bg} />
      <Ruler x={PAGE.w - 98} y={PAGE.h - 2} bg={bg} />
    </g>
  );
}

const Bulkhead = ({ look: { m } }: { look: Look }) => (
  <g>
    <rect width={m.W} height={m.H - m.floor} fill="#4a5258" />
    <rect x={0.45} y={0.35} width={m.W - 0.9} height={m.H - m.floor - 0.35} fill="#2b3238" />
  </g>
);

/** Кутия без дъно: капак, четири стени и клапи */
function BoxNet({ look, i, x, y }: { look: Look; i: number; x: number; y: number }) {
  const b = look.m.boxes[i];
  const L = (b.x1 - b.x0) * K;
  const W = b.w * K;
  const H = b.h * K;
  const c = boxColor(look, b.fill);
  const [x0, y0] = [x + H + 3.5, y + H + 3.5];
  const wall = (rx: number, ry: number, rw: number, rh: number) => (
    <g>
      <rect x={rx} y={ry} width={rw} height={rh} fill={c} />
      <rect x={rx} y={ry} width={rw} height={rh} fill="#000" fillOpacity={0.12} />
    </g>
  );
  return (
    <g>
      <Tab a={[x0, y0 - H]} b={[x0 + L, y0 - H]} n="" depth={3.5} />
      <Tab a={[x0 + L, y0 + W + H]} b={[x0, y0 + W + H]} n="" depth={3.5} />
      <Tab a={[x0 - H, y0 + W]} b={[x0 - H, y0]} n="" depth={3.5} />
      <Tab a={[x0 + L + H, y0]} b={[x0 + L + H, y0 + W]} n="" depth={3.5} />
      {/* клапи, които държат ъглите */}
      {[[x0, y0 - H, x0, y0], [x0, y0 + W, x0, y0 + W + H]].map(([p, q, r, s], k) => <polygon key={k} points={pts([[p, q], [r, s], [r - 3, s - 0.6], [p - 3, q + 0.6]])} fill="#e9ecee" stroke="#111" strokeWidth={0.25} />)}
      {[[x0 + L, y0 - H, x0 + L, y0], [x0 + L, y0 + W, x0 + L, y0 + W + H]].map(([p, q, r, s], k) => <polygon key={k} points={pts([[p, q], [r, s], [r + 3, s - 0.6], [p + 3, q + 0.6]])} fill="#e9ecee" stroke="#111" strokeWidth={0.25} />)}
      {wall(x0, y0 - H, L, H)}
      {wall(x0, y0 + W, L, H)}
      {wall(x0 - H, y0, H, W)}
      {wall(x0 + L, y0, H, W)}
      <g transform={`translate(${x0} ${y0}) scale(${K})`}><Lid look={look} i={i} /></g>
      <Fold a={[x0, y0]} b={[x0 + L, y0]} />
      <Fold a={[x0, y0 + W]} b={[x0 + L, y0 + W]} />
      <Fold a={[x0, y0]} b={[x0, y0 + W]} />
      <Fold a={[x0 + L, y0]} b={[x0 + L, y0 + W]} />
      <text x={x0 + 2.5} y={y0 + 4.5} fontSize={3.4} fontWeight="700" fill="#000" fillOpacity={0.6} fontFamily="Arial, sans-serif">{i + 1}</text>
    </g>
  );
}
const boxSize = (m: PaperModel, i: number) => ({ w: (m.boxes[i].x1 - m.boxes[i].x0 + m.boxes[i].h * 2) * K + 7, h: (m.boxes[i].w + m.boxes[i].h * 2) * K + 7 });

/** Кутиите една до друга, на нов ред, ако не се събират */
function packBoxes(m: PaperModel) {
  let bx = 0;
  let by = 9;
  let rowH = 0;
  const boxes: { x: number; y: number }[] = [];
  for (let i = 0; i < m.boxes.length; i++) {
    const s = boxSize(m, i);
    if (bx && bx + s.w > 172) [bx, by, rowH] = [0, by + rowH + 2, 0];
    boxes.push({ x: bx, y: by });
    bx += s.w + 2;
    rowH = Math.max(rowH, s.h);
  }
  return { boxes, by, rowH };
}

/** Огледало: две половини, сгъваш ги гръб в гръб, пръчицата влиза под ръба на покрива */
const Mirror = ({ x, y }: { x: number; y: number }) => (
  <g>
    {[0, 1].map((k) => (
      <g key={k} transform={`translate(${x + (k ? 0.01 : 0)} ${y}) scale(${k ? 1 : -1} 1)`}>
        <path d="M0 0H7V2.2H4.4Q5 3 5 4.6V10.4Q5 12.6 3 12.6H0Z" fill="#14181b" stroke="#111" strokeWidth={0.25} />
        <path d="M.6 4H4.2V11.4H.6Z" fill={k ? "#8ea2ae" : "#20262a"} />
        <rect x={4.6} y={0} width={2.4} height={2.2} fill="#e9ecee" stroke="#111" strokeWidth={0.2} />
      </g>
    ))}
    <Fold a={[x, y]} b={[x, y + 12.6]} />
  </g>
);

const steps = (m: PaperModel, bg: boolean) => {
  const two = m.parts.length > 1;
  const l = bg
    ? [
        "Печатай на дебела хартия (160–200 г), мащаб 100 %, без „побиране на страницата“.",
        "Прокарай тъп нож или химикалка без мастило по пунктира. Така ръбовете стават остри.",
        "Изрежи по плътната линия. Клапите остават за частта.",
        "Сгъни всичко назад. Залепи предницата и задницата за двете страни: А и Б.",
        "Затвори пода: В за лявата страна, Г и Д зад предницата и задницата.",
        m.boxes.length ? "Сглоби кутиите и ги залепи на покрива върху същите номера." : "Покривът е гладък, няма кутии за лепене.",
        two && "Сглоби и втората част. Хармониката сгъни на две, после зигзаг, и залепи краищата ѝ между частите. Автобусът завива.",
        "Залепи колелата на картон от кутия, изрежи ги и ги сложи върху нарисуваните. Автобусът стъпва на тях.",
        "Сгъни огледалата на две и пъхни пръчицата под предния ръб на покрива.",
        m.poles && "Навий щангите на тънка сламка или кламер и ги залепи зад кутия 2.",
        "Сгъни табелката и спирката и ги сложи до модела.",
      ]
    : [
        "Print on thick paper (160–200 g) at 100% scale, not “fit to page”.",
        "Score the dashed lines with a blunt knife or an empty pen for sharp edges.",
        "Cut along the solid lines. Keep the tabs.",
        "Fold everything back. Glue front and rear to both sides: А and Б.",
        "Close the floor: В to the left side, Г and Д behind front and rear.",
        m.boxes.length ? "Build the boxes and glue them on the roof over the same numbers." : "The roof is smooth, no boxes to add.",
        two && "Build the second part. Fold the bellows in half, then zigzag, and glue its ends between the parts. The bus can turn.",
        "Glue the wheels onto box cardboard, cut out and place over the printed ones. The bus stands on them.",
        "Fold the mirrors in half and slip the stub under the front edge of the roof.",
        m.poles && "Roll the poles around a thin straw or paper clip and glue them behind box 2.",
        "Fold the name plate and the stop sign and stand them next to the model.",
      ];
  return l.filter((x): x is string => !!x);
};
const wrap = (s: string, n: number) => s.split(" ").reduce<string[]>((out, w) => (out.length && (out[out.length - 1] + " " + w).length <= n ? [...out.slice(0, -1), `${out[out.length - 1]} ${w}`] : [...out, w]), []);

function layoutSteps(list: string[]) {
  const out: { lines: string[]; y: number }[] = [];
  let y = 19;
  for (const s of list) {
    const lines = wrap(s, 54);
    out.push({ lines, y });
    y += lines.length * 3.9 + 1.8;
  }
  return out;
}

/** Лист с дребните части и указанията */
export function PartsSheet({ look, bg }: { look: Look; bg: boolean }) {
  const { m } = look;
  const r = (m.wheel / 2) * K;
  const { boxes, by, rowH } = packBoxes(m);
  const y1 = m.boxes.length ? by + rowH + 6 : 12;
  const wheels = m.axles.flatMap((_, i) => [i, i]);
  const bellows = m.parts.length > 1;
  const bw = (m.W - 0.12) * K;
  const bh = (m.H - m.floor - 0.15) * K;
  const y2 = y1 + 2 * r + 5;
  const guide = layoutSteps(steps(m, bg));
  return (
    <g fontFamily="Arial, sans-serif">
      {boxes.map((p, i) => <BoxNet key={i} look={look} i={i} {...p} />)}
      {wheels.map((ax, i) => <g key={i} transform={`translate(${r + 1 + i * (2 * r + 3)} ${y1 + r})`}><Tyre r={r} twin={ax > 0} /><circle r={r} {...cut} /></g>)}
      <Mirror x={8 + wheels.length * (2 * r + 3) + 1} y={y1} />
      <Mirror x={8 + wheels.length * (2 * r + 3) + 18} y={y1} />
      {m.poles && [0, 1].map((i) => <g key={i}><rect x={0} y={y2 + 33 + i * 7} width={5.6 * K} height={5} fill="#2a3035" stroke="#111" strokeWidth={0.25} /></g>)}
      {/* табелка: призма с три лица */}
      <g transform={`translate(0 ${y2})`}>
        <Tab a={[100, 30]} b={[0, 30]} n="" depth={3} />
        {[0, 1, 2].map((i) => <rect key={i} x={0} y={i * 10} width={100} height={10} fill={i === 1 ? "#0e2a3b" : "#17394e"} />)}
        <text x={5} y={16.6} fontSize={m.name.length > 24 ? 3.7 : 4.6} fontWeight="700" fill="#fff">{m.name}</text>
        <text x={95} y={16.6} fontSize={4.6} fontWeight="700" textAnchor="end" fill="#ffb52e">{look.plate}</text>
        <Fold a={[0, 10]} b={[100, 10]} />
        <Fold a={[0, 20]} b={[100, 20]} />
        <path d="M0 30V0H100V30" {...cut} />
      </g>
      {/* спирка: две лица и основа */}
      <g transform={`translate(112 ${y2})`}>
        {[0, 1].map((k) => (
          <g key={k} transform={k ? "translate(32 0) scale(-1 1)" : ""}>
            <path d="M16 0H2V17H12.5V29H4V35H16Z" fill="#e8ecef" stroke="#111" strokeWidth={0.25} />
            <rect x={2} y={0} width={14} height={17} fill="#0b6fa4" />
          </g>
        ))}
        {[9, 23].map((x) => (
          <g key={x} fill="#fff" textAnchor="middle">
            <rect x={x - 3.4} y={1.6} width={6.8} height={5.4} rx={1.2} />
            <rect x={x - 2.4} y={2.6} width={4.8} height={2} rx={0.4} fill="#0b6fa4" />
            <circle cx={x - 1.7} cy={6.9} r={0.8} /><circle cx={x + 1.7} cy={6.9} r={0.8} />
            <text x={x} y={13.4} fontSize={Math.min(5, 14 / Math.max(2, look.line.length))} fontWeight="800">{look.line}</text>
          </g>
        ))}
        <Fold a={[16, 0]} b={[16, 29]} />
        <Fold a={[4, 29.4]} b={[28, 29.4]} />
        <path d="M16 29.4V35" {...cut} />
      </g>
      {/* хармоника: сгъва се по дължина, после зигзаг */}
      {bellows && (
        <g transform={`translate(0 ${Math.min(y2 + 38, PAGE.h - 8 - 2 * bh)})`}>
          <rect width={bw * 5} height={2 * bh} fill="#5b646b" />
          {[0, 1, 2, 3, 4].map((i) => Array.from({ length: 6 }, (_, k) => <path key={`${i}${k}`} d={`M${i * bw + ((k + 0.5) * bw) / 6} 0V${2 * bh}`} stroke="#4a5258" strokeWidth={0.6} />))}
          {[1, 2, 3, 4].map((i) => <Fold key={i} a={[i * bw, 0]} b={[i * bw, 2 * bh]} />)}
          <Fold a={[0, bh]} b={[bw * 5, bh]} />
          <rect width={bw * 5} height={2 * bh} {...cut} />
        </g>
      )}
      {/* указания */}
      <text x={184} y={12} fontSize={4.6} fontWeight="700">{bg ? "Как се прави" : "How to build it"}</text>
      {guide.map(({ lines, y }, i) => (
        <g key={i}>
          <circle cx={186.4} cy={y - 1} r={2.4} fill="#0e2a3b" />
          <text x={186.4} y={y} fontSize={2.9} fontWeight="700" textAnchor="middle" fill="#fff">{i + 1}</text>
          {lines.map((l, k) => <text key={k} x={191} y={y + k * 3.9} fontSize={3.1} fill="#111">{l}</text>)}
        </g>
      ))}
    </g>
  );
}
