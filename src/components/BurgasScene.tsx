import { BusSilhouette } from "@/components/BusSilhouette";
import type { Silhouette } from "@/lib/fleet";

type Car = { silhouette: Silhouette; color: string };

const TREES = [250, 292, 322, 372, 700, 742, 780, 838, 40, 88, 132, 1010, 1066, 1120, 1168];
// 🎆 фойерверки за Нова година: x, y, радиус, цвят, закъснение (показват се само с класа ny, globals.css)
const FIREWORKS = [
  [372, 46, 38, "#e8a72b", 0], [640, 42, 34, "#d6457a", -1.7], [850, 50, 40, "#2f7fc4", -3.1], [130, 48, 40, "#2fa86a", -2.3], [1080, 46, 42, "#e8a72b", -0.9],
] as const;
const RAYS = Array.from({ length: 12 }, (_, i) => i * 30);
const PIER = [414, 446, 478, 510, 542, 574, 606];

/** Рисувана картинка на Бургас: заливът, Мостът в Морската градина, кранове, св. Анастасия и нашите коли. Цветовете са в globals.css (--sc-…). */
export function BurgasScene({ models, className = "" }: { models: Car[]; className?: string }) {
  const pick = (k: Silhouette) => models.find((m) => m.silhouette === k)?.color;
  const cars = [
    { kind: "12m" as const, color: pick("12m"), x: 270 },
    { kind: "18m" as const, color: pick("18m"), x: 486 },
    { kind: "trolley" as const, color: pick("trolley"), x: 696 },
  ].filter((c): c is { kind: "12m" | "18m" | "trolley"; color: string; x: number } => !!c.color);

  return (
    <svg viewBox="0 0 1200 250" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className={`burgas-scene block w-full ${className}`}>
      <circle cx="760" cy="68" r="19" fill="var(--sc-sun)" />
      <g className="ny-sky">
        {FIREWORKS.map(([x, y, r, color, delay]) => (
          <g key={x} transform={`translate(${x} ${y})`}>
            <g className="ny-fw" style={{ animationDelay: `${delay}s` }} stroke={color} fill={color} strokeWidth="2.6" strokeLinecap="round">
              {RAYS.map((a) => (
                <g key={a} transform={`rotate(${a})`}>
                  <path d={`M0 ${-r * 0.35}V${-r * 0.78}`} />
                  <circle cy={-r} r="2.4" stroke="none" />
                </g>
              ))}
            </g>
          </g>
        ))}
      </g>
      {/* Странджа отвъд залива */}
      <path d="M0 122V98L110 82 220 94 330 76 450 96 560 88 680 104 800 110 900 122z" fill="var(--sc-hill)" />
      <rect y="120" width="1200" height="90" fill="var(--sc-sea)" />
      <path d="M0 150q30-7 60 0t60 0 60 0 60 0 60 0 60 0 60 0 60 0 60 0 60 0 60 0 60 0 60 0 60 0 60 0 60 0 60 0 60 0 60 0 60 0V210H0z" fill="var(--sc-sea2)" />
      <g stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".55">
        <path d="M690 134h34M760 142h22M880 138h40M330 139h26M650 172h40M880 168h30M1010 140h36M90 140h40" />
      </g>
      {/* пристанището */}
      <g transform="translate(-48 0)">
      <g fill="none" stroke="var(--sc-crane)" strokeWidth="4" strokeLinejoin="round">
        <path d="M246 122V84M270 122V84M240 84H276M258 84V66L322 56M258 66L232 74M258 66V56L322 56" />
        <path d="M172 122V90M194 122V90M166 90H200M183 90V74L238 65M183 74L160 81" />
      </g>
      <path d="M140 118H352V126H140z" fill="var(--sc-stone)" />
      </g>
      {/* остров Света Анастасия */}
      <g transform="translate(-72 0)">
      <path d="M846 124q14-15 38-14 22-9 46-3 26-3 44 8 10 3 14 9z" fill="var(--sc-rock)" />
      <path d="M896 108V96l9-7 9 7v12zM918 108v-8h22v8z" fill="var(--sc-white)" />
      <path d="M893 97l12-10 12 10zM915 101l4-6h20l4 6z" fill="var(--sc-roof)" />
      <path d="M953 110l2-28h8l2 28z" fill="var(--sc-white)" />
      <path d="M953 82h12v-7l-6-5-6 5z" fill="var(--sc-roof)" />
      </g>
      {/* лодка */}
      <path d="M716 118l0-34 22 34zM712 118V92l-14 26z" fill="var(--sc-white)" />
      <path d="M694 121h48l-7 9h-34z" fill="var(--sc-roof)" />
      {/* Мостът */}
      <g fill="var(--sc-pier)">
        {PIER.map((x) => <rect key={x} x={x} y="146" width="7" height="42" />)}
        <path d="M382 138H640V147H382z" />
        <path d="M588 112H668V119H588zM600 119h6v20h-6zM650 119h6v68h-6zM632 147h6v40h-6zM584 138h88v9h-88z" />
      </g>
      <path d="M384 137V128H588V137M418 128v9M452 128v9M486 128v9M520 128v9M554 128v9M592 111v-9h72v9M610 102v9M628 102v9M646 102v9" fill="none" stroke="var(--sc-pier)" strokeWidth="2" />
      {/* чайки */}
      <path d="M430 60q9-9 16 0 8-9 17 0M560 40q7-7 13 0 6-7 13 0M664 66q6-6 11 0 5-6 11 0" fill="none" stroke="var(--sc-gull)" strokeWidth="2.6" strokeLinecap="round" />
      {/* Морската градина */}
      <path d="M0 184Q160 172 330 182T640 188 900 180 1200 184V230H0z" fill="var(--sc-green)" />
      {TREES.map((x, i) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <rect x="-2.5" y="172" width="5" height="26" fill="var(--sc-trunk)" />
          <ellipse cy={164 - (i % 3) * 3} rx={15 + (i % 2) * 4} ry={19 + (i % 3) * 3} fill={i % 2 ? "var(--sc-tree)" : "var(--sc-tree2)"} />
        </g>
      ))}
      <rect y="218" width="1200" height="32" fill="var(--sc-road)" />
      <path d="M0 243H1200" stroke="#fff" strokeWidth="2" strokeDasharray="26 22" opacity=".35" />
      {cars.map((c) => <BusSilhouette key={c.kind} kind={c.kind} color={c.color} box={{ x: c.x, y: 155, width: 226, height: 82 }} />)}
    </svg>
  );
}
