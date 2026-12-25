import { useId, type ReactNode } from "react";
import { along, folds, unrolled, type PaperModel, type Paint, type Pt } from "@/lib/paper-models";
import { inkOn } from "@/lib/ink";

/** Всичко тук е в метри; листът го смалява до 1:72. */
export type Look = { m: PaperModel; paint: Paint; plate: string; line: string; dest: string };
const DARK = "#14191d";
const LED = "var(--font-led), monospace";

/** Общи преливки – веднъж на страницата */
export const Defs = () => (
  <svg width="0" height="0" className="absolute" aria-hidden="true">
    <defs>
      <linearGradient id="pb-glass" x1="0" y1="0" x2="0.35" y2="1">
        <stop offset="0" stopColor="#8fa9b8" />
        <stop offset="0.45" stopColor="#4d6675" />
        <stop offset="0.46" stopColor="#3b515e" />
        <stop offset="1" stopColor="#22313b" />
      </linearGradient>
      <linearGradient id="pb-shine" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff" stopOpacity="0.28" />
        <stop offset="0.35" stopColor="#fff" stopOpacity="0" />
        <stop offset="1" stopColor="#000" stopOpacity="0.18" />
      </linearGradient>
      <radialGradient id="pb-lamp">
        <stop offset="0" stopColor="#fff" />
        <stop offset="0.55" stopColor="#dfe8ee" />
        <stop offset="1" stopColor="#7d8a93" />
      </radialGradient>
      <radialGradient id="pb-red">
        <stop offset="0" stopColor="#ff8a7a" />
        <stop offset="0.6" stopColor="#d32222" />
        <stop offset="1" stopColor="#7e1010" />
      </radialGradient>
      <radialGradient id="pb-rim">
        <stop offset="0" stopColor="#dfe3e6" />
        <stop offset="1" stopColor="#8b949b" />
      </radialGradient>
      <pattern id="pb-dots" width="0.03" height="0.03" patternUnits="userSpaceOnUse">
        <path d="M0 0H0.03M0 0V0.03" stroke="#0a0805" strokeWidth="0.009" />
      </pattern>
      <pattern id="pb-vent" width="0.07" height="0.06" patternUnits="userSpaceOnUse">
        <rect width="0.07" height="0.06" fill="#23292e" />
        <path d="M0 0.03H0.07" stroke="#59636b" strokeWidth="0.018" />
      </pattern>
      <pattern id="pb-hazard" width="0.16" height="0.16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="0.16" height="0.16" fill="#17191b" />
        <rect width="0.08" height="0.16" fill="#f2b51d" />
      </pattern>
    </defs>
  </svg>
);

const Lamp = ({ x, y, r, red = false }: { x: number; y: number; r: number; red?: boolean }) => (
  <g>
    <circle cx={x} cy={y} r={r} fill="#1a1f23" />
    <circle cx={x} cy={y} r={r * 0.82} fill={red ? "url(#pb-red)" : "url(#pb-lamp)"} />
  </g>
);

/** Светеща табела: линия и посока */
function Sign({ x, y, w, h, look, only }: { x: number; y: number; w: number; h: number; look: Look; only?: "line" }) {
  const fs = h * 0.86;
  const room = w - 0.14 - (look.line ? look.line.length * fs * 0.52 + 0.1 : 0);
  const fit = Math.min(fs, room / Math.max(1, look.dest.length * 0.52));
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={0.03} fill="#0a0805" />
      <g fontFamily={LED} fill={look.m.led}>
        {only ? (
          <text x={x + w / 2} y={y + h * 0.8} fontSize={Math.min(fs, (w - 0.06) / Math.max(1, look.line.length * 0.55))} textAnchor="middle">{look.line}</text>
        ) : (
          <>
            <text x={x + 0.07} y={y + h * 0.8} fontSize={fs}>{look.line}</text>
            <text x={x + w - 0.07} y={y + h / 2 + fit * 0.32} fontSize={fit} textAnchor="end">{look.dest}</text>
          </>
        )}
      </g>
      <rect x={x} y={y} width={w} height={h} rx={0.03} fill="url(#pb-dots)" />
    </g>
  );
}

const Plate = ({ x, y, text }: { x: number; y: number; text: string }) => (
  <g>
    <rect x={x - 0.27} y={y} width={0.54} height={0.13} rx={0.015} fill="#fff" stroke="#111" strokeWidth={0.01} />
    <rect x={x - 0.265} y={y + 0.005} width={0.045} height={0.12} fill="#1c47a0" />
    <text x={x + 0.02} y={y + 0.102} fontSize={Math.min(0.105, 0.62 / Math.max(5, text.length))} fontWeight="700" textAnchor="middle" fill="#111" fontFamily="Arial, sans-serif">{text}</text>
  </g>
);

/** „Аз обичам ♥ Бургас“ */
const Slogan = ({ x, y, color, size = 0.17 }: { x: number; y: number; color: string; size?: number }) => (
  <g>
    <path transform={`translate(${x + size * 0.45} ${y - size * 0.35}) scale(${size * 1.05})`} d="M0 .55C-.75 0-.6-.62-.25-.62-.1-.62 0-.48 0-.38 0-.48.1-.62.25-.62.6-.62.75 0 0 .55Z" fill="#dc2b36" />
    <text x={x} y={y} fontSize={size} textAnchor="middle" fill={color} fontFamily="Georgia, 'Times New Roman', serif">Аз обичам Бургас</text>
  </g>
);
const Brand = ({ x, y, color, size = 0.24 }: { x: number; y: number; color: string; size?: number }) => (
  <text x={x} y={y} fontSize={size} textAnchor="middle" fontStyle="italic" fontWeight="800" fill={color} fontFamily="Arial, sans-serif" letterSpacing={-0.01}>бургасбус</text>
);
const Wipers = ({ w, y }: { w: number; y: number }) => (
  <path d={`M${w * 0.28} ${y}L${w * 0.52} ${y - 0.2}M${w * 0.62} ${y}L${w * 0.88} ${y - 0.2}`} stroke="#0b0e10" strokeWidth={0.03} fill="none" />
);
/** Лицето зад стъклото: волан, табло, седалка */
const Inside = ({ w, y }: { w: number; y: number }) => (
  <g opacity={0.75}>
    <rect x={w * 0.6} y={y - 0.75} width={0.42} height={0.6} rx={0.1} fill="#141c22" />
    <path d={`M${w * 0.1} ${y}Q${w / 2} ${y - 0.26} ${w * 0.9} ${y}Z`} fill="#10161a" />
    <ellipse cx={w * 0.69} cy={y - 0.16} rx={0.24} ry={0.11} fill="none" stroke="#0a0d10" strokeWidth={0.035} />
    <path d={`M${w * 0.22} ${y - 0.1}V${y - 0.95}`} stroke="#e8c02c" strokeWidth={0.025} />
  </g>
);
const Glint = ({ d }: { d: string }) => <path d={d} fill="#fff" opacity={0.13} />;

/** Предницата, развита в една ивица: горе е покривът */
export function Front({ look }: { look: Look }) {
  const { m, paint } = look;
  const w = m.W;
  const v = along(m.front);
  const end = unrolled(m.front);
  const c = w / 2;
  const roofLine = folds(m.front)[0].v1;
  const both = (f: (side: 1 | -1) => ReactNode) => [<g key="l">{f(-1)}</g>, <g key="r">{f(1)}</g>];

  if (m.face === "irizar") {
    return (
      <g>
        <rect width={w} height={end} fill={paint.low} />
        <path d={`M${w * 0.16} 0H${w * 0.84}L${w * 0.76} ${v(2.72)}H${w * 0.24}Z`} fill="#eef2f4" />
        <path d={`M.14 ${v(2.62)}Q.14 ${v(2.76)} .34 ${v(2.76)}H${w - 0.34}Q${w - 0.14} ${v(2.76)} ${w - 0.14} ${v(2.62)}L${w - 0.1} ${v(1.3)}Q${c} ${v(1.02)} .1 ${v(1.3)}Z`} fill={DARK} />
        <Sign x={0.26} y={v(2.68)} w={w - 0.52} h={v(2.36) - v(2.68)} look={look} />
        <path d={`M.2 ${v(2.3)}H${w - 0.2}L${w - 0.17} ${v(1.38)}Q${c} ${v(1.16)} .17 ${v(1.38)}Z`} fill="url(#pb-glass)" />
        <Inside w={w} y={v(1.32)} />
        <Glint d={`M${w * 0.18} ${v(2.3)}H${w * 0.36}L${w * 0.2} ${v(1.38)}H${w * 0.09}Z`} />
        <Wipers w={w} y={v(1.24)} />
        <path d={`M.1 ${v(1.27)}Q${c} ${v(0.98)} ${w - 0.1} ${v(1.27)}L${w - 0.42} ${v(0.95)}Q${c} ${v(0.62)} .42 ${v(0.95)}Z`} fill="#1d3a78" />
        <text x={c} y={v(1.0)} fontSize={0.15} fontWeight="800" textAnchor="middle" fill="#cfd8dd" fontFamily="Arial, sans-serif">Irizar</text>
        <circle cx={c} cy={v(0.86)} r={0.075} fill="none" stroke="#cfd8dd" strokeWidth={0.018} />
        <path d={`M${c - 0.03} ${v(0.83)}L${c + 0.035} ${v(0.88)}M${c - 0.035} ${v(0.84)}L${c + 0.03} ${v(0.89)}`} stroke="#cfd8dd" strokeWidth={0.014} />
        <path d={`M${c - 0.62} ${v(1.0)}h.17v.12q0 .07-.085.11q-.085-.04-.085-.11Z`} fill="none" stroke="#cfd8dd" strokeWidth={0.014} />
        {both((s) => (
          <g>
            <path d={`M${c + s * 1.17} ${v(0.96)}L${c + s * 1.2} ${v(0.7)}L${c + s * 0.62} ${v(0.62)}Q${c + s * 0.72} ${v(0.74)} ${c + s * 1.17} ${v(0.96)}Z`} fill="#10151a" />
            <path d={`M${c + s * 1.15} ${v(0.92)}Q${c + s * 0.78} ${v(0.76)} ${c + s * 0.68} ${v(0.65)}`} fill="none" stroke="#fff" strokeWidth={0.03} />
            <Lamp x={c + s * 1.06} y={v(0.77)} r={0.06} />
            <Lamp x={c + s * 0.89} y={v(0.71)} r={0.052} />
            <Lamp x={c + s * 1.05} y={v(0.47)} r={0.05} />
          </g>
        ))}
        {[0, 1, 2].map((i) => <circle key={i} cx={0.42 + i * 0.16} cy={v(0.46)} r={0.06} fill="#fff" stroke="#1c6fb5" strokeWidth={0.02} />)}
        <Plate x={c + 0.12} y={v(0.56)} text={look.plate} />
      </g>
    );
  }
  if (m.face === "metro") {
    return (
      <g>
        <rect width={w} height={end} fill={paint.main} />
        <rect width={w} height={roofLine} fill="#f3f4f2" />
        <path d={`M.1 ${v(2.88)}H${w - 0.1}L${w - 0.3} ${v(1.12)}Q${c} ${v(0.98)} .3 ${v(1.12)}Z`} fill={DARK} />
        <Sign x={0.32} y={v(2.78)} w={w - 0.64} h={0.33} look={look} />
        <path d={`M.18 ${v(2.4)}H${w - 0.18}L${w - 0.33} ${v(1.32)}Q${c} ${v(1.2)} .33 ${v(1.32)}Z`} fill="url(#pb-glass)" />
        <Inside w={w} y={v(1.3)} />
        <Glint d={`M${w * 0.2} ${v(2.4)}H${w * 0.42}L${w * 0.24} ${v(1.32)}H${w * 0.14}Z`} />
        <Wipers w={w} y={v(1.24)} />
        <Slogan x={c} y={v(1.12)} color="#e7eaec" size={0.15} />
        <path d={`M.3 ${v(1.04)}Q${c} ${v(0.86)} ${w - 0.3} ${v(1.04)}Q${w - 0.4} ${v(0.72)} ${c} ${v(0.68)}Q.4 ${v(0.72)} .3 ${v(1.04)}Z`} fill="#f3f4f2" />
        <ellipse cx={c} cy={v(0.79)} rx={0.13} ry={0.065} fill="none" stroke="#8c979e" strokeWidth={0.022} />
        {both((s) => (
          <g>
            <path d={`M${c + s * 1.27} ${v(1.5)}L${c + s * 1.27} ${v(0.62)}L${c + s * 0.92} ${v(0.66)}L${c + s * 0.99} ${v(1.12)}Z`} fill="#0f1316" />
            {[1.02, 0.88, 0.74].map((z, i) => <Lamp key={z} x={c + s * (1.13 - i * 0.03)} y={v(z)} r={0.062} />)}
            <Lamp x={c + s * 1.05} y={v(0.48)} r={0.05} />
          </g>
        ))}
        <Plate x={c} y={v(0.56)} text={look.plate} />
      </g>
    );
  }
  if (m.face === "yutong") {
    return (
      <g>
        <rect width={w} height={end} fill={paint.low} />
        <path d={`M.08 ${v(2.76)}H${w - 0.08}L${w - 0.05} ${v(1.05)}Q${w - 0.3} ${v(0.72)} ${c} ${v(0.66)}Q.3 ${v(0.72)} .05 ${v(1.05)}Z`} fill={DARK} />
        <Sign x={0.22} y={v(2.72)} w={w - 0.44} h={v(2.42) - v(2.72)} look={look} />
        <path d={`M.14 ${v(2.36)}H${w - 0.14}V${v(1.28)}H.14Z`} fill="url(#pb-glass)" />
        <path d={`M.12 ${v(2.74)}V${v(1.28)}Q.12 ${v(1.22)} .2 ${v(1.22)}H${w - 0.2}Q${w - 0.12} ${v(1.22)} ${w - 0.12} ${v(1.28)}V${v(2.74)}`} fill="none" stroke="#f4f8ff" strokeWidth={0.03} />
        <Inside w={w} y={v(1.28)} />
        <Glint d={`M${w * 0.16} ${v(2.36)}H${w * 0.34}L${w * 0.2} ${v(1.28)}H${w * 0.08}Z`} />
        <Wipers w={w} y={v(1.2)} />
        <text x={c} y={v(1.0)} fontSize={0.11} letterSpacing={0.07} textAnchor="middle" fill="#cfd6db" fontFamily="Arial, sans-serif">YUTONG</text>
        <circle cx={c} cy={v(0.89)} r={0.06} fill="none" stroke="#cfd6db" strokeWidth={0.015} />
        <path d={`M${c - 0.75} ${v(0.92)}L${c - 0.6} ${v(0.79)}H${c + 0.6}L${c + 0.75} ${v(0.92)}`} fill="none" stroke="#dfe5e8" strokeWidth={0.022} />
        {both((s) => (
          <g>
            <path d={`M${c + s * 1.14} ${v(1.06)}Q${c + s * 0.95} ${v(0.78)} ${c + s * 0.62} ${v(0.72)}L${c + s * 0.8} ${v(0.9)}Z`} fill="#2b343a" />
            <Lamp x={c + s * 0.98} y={v(0.92)} r={0.058} />
            <Lamp x={c + s * 0.83} y={v(0.82)} r={0.05} />
            <Lamp x={c + s * 0.98} y={v(0.48)} r={0.048} />
          </g>
        ))}
        <Plate x={c + 0.1} y={v(0.56)} text={look.plate} />
      </g>
    );
  }
  if (m.face === "jest") {
    return (
      <g>
        <rect width={w} height={end} fill={paint.main} />
        <path d={`M.2 ${v(2.5)}H${w - 0.2}Q${w - 0.1} ${v(2)} ${w - 0.08} ${v(1.45)}L${w - 0.35} ${v(1.05)}H.35L.08 ${v(1.45)}Q.1 ${v(2)} .2 ${v(2.5)}Z`} fill={DARK} />
        <path d={`M.27 ${v(2.42)}H${w - 0.27}L${w - 0.16} ${v(1.5)}H.16Z`} fill="url(#pb-glass)" />
        <Inside w={w} y={v(1.5)} />
        <Glint d={`M${w * 0.24} ${v(2.42)}H${w * 0.42}L${w * 0.24} ${v(1.5)}H${w * 0.1}Z`} />
        <Sign x={0.32} y={v(1.68)} w={0.6} h={0.17} look={look} only="line" />
        <Wipers w={w} y={v(1.44)} />
        <Slogan x={c} y={v(1.17)} color="#d9dee1" size={0.13} />
        <Brand x={c} y={v(0.94)} color="#1d4f9e" size={0.17} />
        {[0.84, 0.76, 0.68].map((z) => <rect key={z} x={0.5} y={v(z)} width={w - 1} height={0.05} rx={0.02} fill="#23292e" />)}
        <rect x={c - 0.05} y={v(0.8)} width={0.1} height={0.1} fill="#cf2a2a" />
        {both((s) => (
          <g>
            <path d={`M${c + s * 0.93} ${v(1.0)}L${c + s * 0.95} ${v(0.7)}L${c + s * 0.6} ${v(0.72)}L${c + s * 0.7} ${v(0.95)}Z`} fill="#c7ced2" />
            <Lamp x={c + s * 0.84} y={v(0.84)} r={0.07} />
            <Lamp x={c + s * 0.69} y={v(0.79)} r={0.055} />
            <Lamp x={c + s * 0.8} y={v(0.4)} r={0.045} />
          </g>
        ))}
        <Plate x={c} y={v(0.55)} text={look.plate} />
      </g>
    );
  }
  if (m.face === "atak") {
    return (
      <g>
        <rect width={w} height={end} fill={paint.main} />
        <path d={`M.05 ${v(2.74)}H${w - 0.05}V${v(1.0)}L${w - 0.5} ${v(0.84)}H.5L.05 ${v(1.0)}Z`} fill={DARK} />
        <Sign x={0.3} y={v(2.68)} w={w - 0.6} h={v(2.38) - v(2.68)} look={look} />
        <path d={`M.12 ${v(2.32)}H${w - 0.12}V${v(1.22)}H.12Z`} fill="url(#pb-glass)" />
        <Inside w={w} y={v(1.22)} />
        <Glint d={`M${w * 0.16} ${v(2.32)}H${w * 0.34}L${w * 0.18} ${v(1.22)}H${w * 0.06}Z`} />
        <Wipers w={w} y={v(1.14)} />
        <text x={0.72} y={v(0.94)} fontSize={0.09} fontWeight="700" textAnchor="middle" fill="#d6dcdf" fontFamily="Arial, sans-serif">KARSAN</text>
        <text x={w - 0.72} y={v(0.94)} fontSize={0.09} fontWeight="700" textAnchor="middle" fill="#d6dcdf" fontFamily="Arial, sans-serif">ATAK</text>
        <rect x={c - 0.06} y={v(1.02)} width={0.12} height={0.12} fill="#cf2a2a" />
        <path d={`M.5 ${v(0.72)}H${w - 0.5}L${w - 0.62} ${v(0.58)}H.62Z`} fill="#d8dcdd" />
        {both((s) => (
          <g>
            <path d={`M${c + s * 1.15} ${v(0.92)}L${c + s * 1.13} ${v(0.62)}L${c + s * 0.86} ${v(0.6)}L${c + s * 0.8} ${v(0.8)}Z`} fill="#3a444b" />
            <Lamp x={c + s * 1.03} y={v(0.8)} r={0.065} />
            <Lamp x={c + s * 0.93} y={v(0.68)} r={0.05} />
            <Lamp x={c + s * 1.02} y={v(0.44)} r={0.045} />
          </g>
        ))}
        <Plate x={c} y={v(0.55)} text={look.plate} />
      </g>
    );
  }
  const skoda = m.poles;
  return (
    <g>
      <rect width={w} height={end} fill={paint.main} />
      <path d={`M0 ${roofLine * 0.4}H${w}V${v(1.22)}C${w * 0.8} ${v(1.32)} ${w * 0.62} ${v(1.28)} ${w * 0.42} ${v(1.16)}S.2 ${v(0.98)} 0 ${v(0.98)}Z`} fill={DARK} />
      <Sign x={0.26} y={v(2.66)} w={w - 0.52} h={v(2.34) - v(2.66)} look={look} />
      <path d={`M.1 ${v(2.28)}H${w - 0.1}V${v(1.38)}C${w * 0.75} ${v(1.42)} ${w * 0.6} ${v(1.36)} ${w * 0.42} ${v(1.28)}S.2 ${v(1.14)} .1 ${v(1.14)}Z`} fill="url(#pb-glass)" />
      <Inside w={w} y={v(1.34)} />
      <Glint d={`M${w * 0.16} ${v(2.28)}H${w * 0.34}L${w * 0.18} ${v(1.22)}H${w * 0.06}Z`} />
      <Wipers w={w} y={v(1.22)} />
      <Slogan x={c + 0.1} y={v(0.99)} color={inkOn(paint.main) === "#fff" ? "#e4e8ea" : "#2a3138"} />
      {skoda ? (
        <text x={c + 0.1} y={v(0.85)} fontSize={0.1} fontWeight="800" textAnchor="middle" fill="#24302f" fontFamily="Arial, sans-serif">ŠKODA</text>
      ) : (
        <ellipse cx={c + 0.1} cy={v(0.88)} rx={0.14} ry={0.055} fill="none" stroke="#7d8890" strokeWidth={0.022} />
      )}
      <path d={`M0 ${v(0.84)}Q.5 ${v(0.76)} ${c} ${v(0.75)}T${w} ${v(0.84)}V${v(0.7)}Q${w - 0.5} ${v(0.61)} ${c} ${v(0.6)}T0 ${v(0.7)}Z`} fill="#b9c2c8" />
      <text x={c} y={v(0.645)} fontSize={0.09} fontWeight="800" textAnchor="middle" fill="#4a555c" letterSpacing={0.02} fontFamily="Arial, sans-serif">SOLARIS</text>
      <path d={`M0 ${v(0.66)}Q.5 ${v(0.57)} ${c} ${v(0.57)}T${w} ${v(0.66)}V${end}H0Z`} fill={paint.low} />
      {both((s) => (
        <g>
          <path d={`M${c + s * 1.25} ${v(0.88)}L${c + s * 1.25} ${v(0.68)}Q${c + s * 0.9} ${v(0.6)} ${c + s * 0.6} ${v(0.62)}L${c + s * 0.62} ${v(0.76)}Z`} fill="#8d989f" />
          {[1.14, 0.99, 0.85, 0.72].map((x, i) => <Lamp key={x} x={c + s * x} y={v(0.77 - i * 0.03)} r={0.066 - i * 0.004} />)}
          <Lamp x={c + s * 0.95} y={v(0.44)} r={0.05} />
        </g>
      ))}
      <rect x={0.14} y={v(1.0)} width={0.13} height={0.13} rx={0.02} fill="#2b6fc0" />
      <rect x={0.3} y={v(0.99)} width={0.13} height={0.13} rx={0.02} fill="#2b6fc0" />
      <Plate x={c} y={v(0.54)} text={look.plate} />
    </g>
  );
}

/** Задницата, развита по същия начин */
export function Rear({ look }: { look: Look }) {
  const { m, paint } = look;
  const w = m.W;
  const v = along(m.rear);
  const end = unrolled(m.rear);
  const c = w / 2;
  const both = (f: (side: 1 | -1) => ReactNode) => [<g key="l">{f(-1)}</g>, <g key="r">{f(1)}</g>];
  if (m.face === "irizar") {
    return (
      <g>
        <rect width={w} height={end} fill={paint.low} />
        <path d={`M.28 ${v(3.02)}H${w - 0.28}L${w - 0.16} ${v(2)}L${c + 0.35} ${v(1.72)}H${c - 0.35}L.16 ${v(2)}Z`} fill={DARK} />
        <path d={`M.4 ${v(2.92)}H${w - 0.4}L${w - 0.34} ${v(2.12)}H.34Z`} fill="url(#pb-glass)" />
        <Sign x={c - 0.25} y={v(2.88)} w={0.5} h={0.2} look={look} only="line" />
        <path d={`M.16 ${v(1.99)}L${c - 0.35} ${v(1.71)}H${c + 0.35}L${w - 0.16} ${v(1.99)}`} fill="none" stroke="#d9dfe2" strokeWidth={0.025} />
        <text x={c} y={v(1.83)} fontSize={0.16} fontWeight="800" textAnchor="middle" fill="#e6eaec" fontFamily="Arial, sans-serif">Irizar</text>
        <path d={`M${c - 0.2} ${v(1.42)}h.4v.3q0 .16-.2.25q-.2-.09-.2-.25Z`} fill="none" stroke="#000" strokeOpacity={0.3} strokeWidth={0.02} />
        <rect x={0.25} y={v(0.8)} width={w - 0.5} height={0.06} fill="url(#pb-hazard)" />
        {both((s) => <g>{[1.22, 1.08, 0.94].map((z, i) => <Lamp key={z} x={c + s * 1.12} y={v(z)} r={0.06} red={i !== 1} />)}</g>)}
        <Plate x={c - 0.1} y={v(0.66)} text={look.plate} />
      </g>
    );
  }
  if (m.face === "yutong") {
    return (
      <g>
        <rect width={w} height={end} fill={paint.main} />
        <rect x={0.1} y={v(2.72)} width={w - 0.2} height={v(1.7) - v(2.72)} rx={0.06} fill={DARK} stroke="#f4f8ff" strokeWidth={0.025} />
        <rect x={0.22} y={v(2.62)} width={w - 0.44} height={v(1.82) - v(2.62)} rx={0.04} fill="url(#pb-glass)" />
        <Sign x={c - 0.28} y={v(2.58)} w={0.56} h={0.22} look={look} only="line" />
        <path d={`M0 ${v(1.15)}H${w}M0 ${v(0.72)}H${w}`} stroke="#000" strokeOpacity={0.35} strokeWidth={0.015} />
        <text x={w - 0.5} y={v(1.18)} fontSize={0.09} fontWeight="700" textAnchor="middle" fill="#d9e1e8" fontFamily="Arial, sans-serif">YUTONG</text>
        {both((s) => <g><rect x={c + s * 1.1 - 0.08} y={v(1.42)} width={0.16} height={0.62} rx={0.04} fill="#3b0f10" />{[0, 1, 2, 3].map((i) => <rect key={i} x={c + s * 1.1 - 0.06} y={v(1.39) + i * 0.145} width={0.12} height={0.12} rx={0.02} fill="url(#pb-red)" />)}</g>)}
        <Plate x={c} y={v(0.62)} text={look.plate} />
      </g>
    );
  }
  if (m.face === "jest" || m.face === "atak") {
    const lo = m.face === "jest" ? 1.35 : 1.5;
    return (
      <g>
        <rect width={w} height={end} fill={paint.main} />
        <path d={`M.12 ${v(m.H - 0.16)}H${w - 0.12}L${w - 0.2} ${v(lo)}H.2Z`} fill={DARK} />
        <path d={`M.22 ${v(m.H - 0.28)}H${w - 0.22}L${w - 0.28} ${v(lo + 0.25)}H.28Z`} fill="url(#pb-glass)" />
        <Sign x={w - 0.72} y={v(m.H - 0.32)} w={0.38} h={0.2} look={look} only="line" />
        <rect x={c - 0.05} y={v(lo + 0.17)} width={0.1} height={0.1} fill="#cf2a2a" />
        <rect x={0.4} y={v(lo - 0.2)} width={w - 0.8} height={0.16} fill="url(#pb-vent)" opacity={0.55} />
        {both((s) => <g>{[1.18, 0.98, 0.78].map((z, i) => <Lamp key={z} x={c + s * (c - 0.16)} y={v(z)} r={0.065} red={i !== 1} />)}</g>)}
        <Plate x={c} y={v(0.72)} text={look.plate} />
      </g>
    );
  }
  return (
    <g>
      <rect width={w} height={end} fill={paint.main} />
      <path d={`M.12 ${v(m.H - 0.06)}H${w - 0.12}Q${w - 0.05} ${v(m.H - 0.1)} ${w - 0.05} ${v(m.H - 0.3)}V${v(1.32)}H.05V${v(m.H - 0.3)}Q.05 ${v(m.H - 0.1)} .12 ${v(m.H - 0.06)}Z`} fill={DARK} />
      <path d={`M${w * 0.34} ${v(2.15)}H${w - 0.16}V${v(1.42)}H${w * 0.42}Z`} fill="url(#pb-glass)" />
      <Sign x={w * 0.36} y={v(2.52)} w={0.6} h={0.27} look={look} only="line" />
      <text x={w - 0.32} y={v(1.16)} fontSize={0.09} fontStyle="italic" textAnchor="middle" fill={inkOn(paint.main)} fontFamily="Arial, sans-serif">{m.poles ? "26Tr" : m.parts.length > 1 ? "Urbino 18" : "Urbino 12"}</text>
      <rect x={0} y={v(0.86)} width={w} height={0.15} fill="#aab4ba" />
      <text x={c} y={v(0.755)} fontSize={0.1} fontWeight="800" textAnchor="middle" fill="#3f4a51" fontFamily="Arial, sans-serif">SOLARIS</text>
      <rect x={0} y={v(0.71)} width={w} height={end - v(0.71)} fill={paint.low} />
      {[1.22, 1.22].map((z, i) => <g key={i}><circle cx={0.16 + i * 0.16} cy={v(z)} r={0.065} fill="#fff" stroke="#c9252c" strokeWidth={0.018} /><text x={0.16 + i * 0.16} y={v(z) + 0.022} fontSize={0.06} textAnchor="middle" fill="#111" fontFamily="Arial, sans-serif">{i ? "100" : "90"}</text></g>)}
      {both((s) => <g>{[1.14, 0.98, 0.83].map((x, i) => <Lamp key={x} x={c + s * x} y={v(0.79)} r={0.07} red={i !== 1} />)}<Lamp x={c + s * 1.1} y={v(m.H - 0.26)} r={0.06} red /></g>)}
      <Plate x={c} y={v(0.6)} text={look.plate} />
    </g>
  );
}

export const Tyre = ({ r, twin }: { r: number; twin: boolean }) => (
  <g>
    <circle r={r} fill="#16181a" />
    <circle r={r * 0.94} fill="none" stroke="#3a3f43" strokeWidth={r * 0.03} />
    <circle r={r * 0.62} fill="url(#pb-rim)" stroke="#4d565c" strokeWidth={r * 0.04} />
    <circle r={r * (twin ? 0.46 : 0.5)} fill={twin ? "#4a5359" : "#c3cacf"} />
    {Array.from({ length: 10 }, (_, i) => {
      const a = (i * Math.PI) / 5;
      return <circle key={i} cx={(Math.cos(a) * r * (twin ? 0.54 : 0.34)).toFixed(4)} cy={(Math.sin(a) * r * (twin ? 0.54 : 0.34)).toFixed(4)} r={r * 0.045} fill="#5b656c" />;
    })}
    <circle r={r * 0.2} fill={twin ? "#8f999f" : "#6d777e"} stroke="#39424a" strokeWidth={r * 0.03} />
  </g>
);

/** Контурът на страната: x от носа назад, z от земята нагоре */
export function outline(m: PaperModel, i: number): Pt[] {
  const [a, b] = m.parts[i];
  const front = i === 0 ? m.front.map(([d, z]) => [a + d, z] as Pt) : ([[a, m.H], [a, m.floor]] as Pt[]);
  const rear = i === m.parts.length - 1 ? m.rear.map(([d, z]) => [b - d, z] as Pt) : ([[b, m.H], [b, m.floor]] as Pt[]);
  return [...front, ...rear.reverse()];
}

/** Едната страна на една част. right = страната с вратите, носът е надясно. */
export function Side({ look, part, right }: { look: Look; part: number; right: boolean }) {
  const id = useId();
  const { m, paint } = look;
  const [a, b] = m.parts[part];
  const X = (x: number) => (right ? b - x : x - a);
  const Y = (z: number) => m.H - z;
  const box = (x0: number, x1: number, z0: number, z1: number) => ({ x: Math.min(X(x0), X(x1)), y: Y(z1), width: Math.abs(x1 - x0), height: z1 - z0 });
  const first = part === 0;
  const last = part === m.parts.length - 1;
  const doors = right ? m.doors.filter(([d]) => d >= a && d < b) : [];
  const [z0, z1] = m.band;
  // Прозорците: между вратите, на парчета до 1,5 м
  // стъклото на шофьора свършва тук
  const cab = first ? a + (right ? (m.doors[0][0] < 1.6 ? m.doors[0][0] - 0.05 : 1.85) : 1.55 + m.front[1][0] * 0.6) : 0;
  const edges = [first ? (right ? Math.min(cab, m.doors[0][0]) : cab) : a + 0.15, ...doors.flat(), b - 0.35];
  const panes: [number, number][] = [];
  for (let i = 0; i < edges.length; i += 2) {
    const [p, q] = [edges[i] + 0.06, edges[i + 1] - 0.06];
    const n = Math.max(1, Math.round((q - p) / 1.45));
    if (q - p > 0.4) for (let k = 0; k < n; k++) panes.push([p + ((q - p) * k) / n + 0.025, p + ((q - p) * (k + 1)) / n - 0.025]);
  }
  const top = Math.min(z1 - 0.12, m.door - 0.02);
  const metro = m.face === "metro";
  const irizar = m.face === "irizar";
  const blackBody = irizar;
  const axles = m.axles.filter((x) => x > a && x < b);
  const poly = outline(m, part).map(([x, z]) => `${X(x).toFixed(3)},${Y(z).toFixed(3)}`).join(" ");
  const slope = m.front.filter(([, z]) => z >= z0 - 0.05);
  return (
    <g>
      <clipPath id={id}><polygon points={poly} /></clipPath>
      <g clipPath={`url(#${id})`}>
        <rect {...box(a, b, 0, m.H)} fill={paint.main} />
        {/* черната ивица с прозорците */}
        {!blackBody && <rect {...box(a, b - (last ? 0.12 : 0), z0, z1)} fill={DARK} />}
        {blackBody && <rect {...box(a, b, m.H - 0.12, m.H)} fill={paint.roof} />}
        {metro ? (
          <>
            <rect {...box(a + (first ? 2.3 : 0), b, m.floor, z0)} fill={paint.low} />
            <rect {...box(a, b, m.floor, 0.48)} fill={paint.main} />
            {first && <path d={`M${X(3.4)} ${Y(3.1)}Q${X(5.6)} ${Y(3.05)} ${X(6.6)} ${Y(2.62)}H${X(8.6)}Q${X(7.4)} ${Y(3.05)} ${X(5.8)} ${Y(3.1)}Z`} fill="#f3f4f2" />}
          </>
        ) : (
          <rect {...box(a, b, m.floor, m.low)} fill={paint.low} />
        )}
        {/* стъклото на шофьора следва наклона на предницата */}
        {first && slope.length > 1 && (
          <path d={`M${X(a + m.front[1][0] + 0.1)} ${Y(z1 - 0.1)}L${X(cab)} ${Y(z1 - 0.1)}V${Y(z0 + 0.1)}H${X(a + 0.16 + (m.front.find(([, z]) => z <= z0 + 0.15)?.[0] ?? 0))}Z`} fill={right && m.doors[0][0] < 0.6 ? DARK : "url(#pb-glass)"} />
        )}
        {metro && first && <path d={`M${X(a)} ${Y(1.12)}H${X(a + (right ? 1.05 : 1.5))}L${X(a + 0.35)} ${Y(0.62)}H${X(a)}Z`} fill="#0f1316" />}
        {panes.map(([p, q], i) => (
          <g key={i}>
            <rect {...box(p, q, z0 + 0.1, top)} rx={0.05} fill="url(#pb-glass)" />
            {/* седалки и дръжки вътре */}
            {[0.3, 0.72].map((k) => <rect key={k} {...box(p + (q - p) * k - 0.13, p + (q - p) * k + 0.13, z0 + 0.1, z0 + 0.42)} rx={0.06} fill="#17212a" opacity={0.65} />)}
            <path d={`M${X(p + (q - p) * 0.5)} ${Y(top)}V${Y(z0 + 0.1)}`} stroke="#e2bd34" strokeWidth={0.018} opacity={0.6} />
            {i % 2 === 0 && <path d={`M${X(p)} ${Y(top - 0.34)}H${X(q)}`} stroke="#0d1216" strokeWidth={0.03} />}
            <polygon points={`${X(p + 0.1)},${Y(top)} ${X(p + 0.42)},${Y(top)} ${X(p + 0.18)},${Y(z0 + 0.1)} ${X(p + 0.02)},${Y(z0 + 0.1)}`} fill="#fff" opacity={0.12} />
          </g>
        ))}
        {/* фуги между панелите */}
        {Array.from({ length: Math.floor((b - a) / 1.45) }, (_, i) => <path key={i} d={`M${X(a + (i + 1) * 1.45)} ${Y(z0)}V${Y(m.floor)}`} stroke="#000" strokeOpacity={0.22} strokeWidth={0.012} />)}
        <path d={`M${X(a)} ${Y(m.H - 0.13)}H${X(b)}`} stroke="#000" strokeOpacity={0.25} strokeWidth={0.012} />
        {/* решетки на двигателя */}
        {last && <rect {...box(b - 0.95, b - 0.3, 0.8, 1.05)} rx={0.02} fill="url(#pb-vent)" />}
        {irizar && last && (
          <g fill="none" strokeWidth={0.022}>
            {[0, 1, 2, 3, 4].map((i) => {
              const z = 2.98 - i * 0.075;
              const x = b - 0.25;
              const s = 1.1 + ((i * 7) % 5) * 0.32;
              return <g key={i} stroke={i % 2 ? "#dfe8ee" : "#2f9be8"}><path d={`M${X(x)} ${Y(z)}H${X(x - s)}l${right ? 0.09 : -0.09} 0.05H${X(x - s - 0.7 - i * 0.18)}`} /><circle cx={X(x - s - 0.7 - i * 0.18)} cy={Y(z) + 0.05} r={0.025} /></g>;
            })}
          </g>
        )}
        {doors.map(([p, q]) => {
          const h = m.door;
          const mid = (p + q) / 2;
          return (
            <g key={p}>
              <rect {...box(p - 0.04, q + 0.04, m.floor + 0.04, h + 0.05)} rx={0.05} fill="#0c1013" />
              {[[p, mid], [mid, q]].map(([s, t], k) => (
                <g key={k}>
                  <rect {...box(s + 0.025, t - 0.025, m.floor + 0.08, h)} rx={0.05} fill="#262e34" />
                  <rect {...box(s + 0.075, t - 0.075, m.floor + 0.2, h - 0.07)} rx={0.04} fill="url(#pb-glass)" />
                  <path d={`M${X(k ? s + 0.12 : t - 0.12)} ${Y(1.05)}V${Y(1.75)}`} stroke="#e8c02c" strokeWidth={0.028} />
                </g>
              ))}
              <circle cx={X(mid - 0.22)} cy={Y(1.62)} r={0.065} fill="#2b86cf" stroke="#fff" strokeWidth={0.014} />
            </g>
          );
        })}
        {right && first && <Sign x={X(m.doors[0][1] + 1.42)} y={Y(z1 - 0.06)} w={1.3} h={0.24} look={look} />}
        {first && (irizar || m.face === "yutong") && <Brand x={X(right ? (irizar ? 4.3 : 3.6) : 2.6)} y={Y(irizar ? 2.68 : 2.5)} color="#eef2f4" size={0.27} />}
        {/* странични светлини */}
        {[a + 1.95, (a + b) / 2 + 0.4, b - 1.2].map((x) => <rect key={x} {...box(x, x + 0.1, 0.62, 0.67)} rx={0.01} fill="#f08a1c" />)}
        {/* калници */}
        {axles.map((x) => (
          <g key={x}>
            <path d={`M${X(x) - m.wheel * 0.62} ${Y(m.floor)}V${Y(m.wheel * 0.5)}a${m.wheel * 0.62} ${m.wheel * 0.62} 0 0 1 ${m.wheel * 1.24} 0V${Y(m.floor)}Z`} fill="#0b0d0f" />
            <g transform={`translate(${X(x)} ${Y(m.wheel / 2)})`}><Tyre r={m.wheel / 2} twin={x !== m.axles[0]} /></g>
          </g>
        ))}
        <rect {...box(a, b, m.floor, m.H)} fill="url(#pb-shine)" />
      </g>
    </g>
  );
}

/** Покривът отгоре, носът е надясно */
export function Roof({ look, part }: { look: Look; part: number }) {
  const { m, paint } = look;
  const [a, b] = m.parts[part];
  const x0 = a + (part === 0 ? m.front[0][0] : 0);
  const x1 = b - (part === m.parts.length - 1 ? m.rear[0][0] : 0);
  const L = x1 - x0;
  const color = m.face === "irizar" ? "#2b3237" : paint.roof;
  return (
    <g>
      <rect width={L} height={m.W} fill={color} />
      {m.face === "irizar" && <><rect width={L} height={0.16} fill={paint.roof} /><rect y={m.W - 0.16} width={L} height={0.16} fill={paint.roof} /></>}
      {part === 0 && (m.face === "irizar" || m.face === "metro") && <path d={`M${L} ${m.W * 0.16}H${L - 1.1}Q${L - 1.5} ${m.W / 2} ${L - 1.1} ${m.W * 0.84}H${L}Z`} fill="#eef2f4" />}
      {Array.from({ length: Math.floor(L / 1.45) }, (_, i) => <path key={i} d={`M${(i + 1) * 1.45} 0V${m.W}`} stroke="#000" strokeOpacity={0.2} strokeWidth={0.014} />)}
      <path d={`M0 .13H${L}M0 ${m.W - 0.13}H${L}`} stroke="#000" strokeOpacity={0.2} strokeWidth={0.014} />
      {[0.22, 0.78].map((k) => <rect key={k} x={L * k - 0.35} y={m.W / 2 - 0.35} width={0.7} height={0.7} rx={0.07} fill="#fff" fillOpacity={0.16} stroke="#000" strokeOpacity={0.35} strokeWidth={0.018} />)}
    </g>
  );
}

export const boxColor = (look: Look, fill: "main" | "low" | "dark") => (fill === "dark" ? "#333b41" : look.paint[fill]);
/** Капакът на кутия върху покрива */
export function Lid({ look, i }: { look: Look; i: number }) {
  const b = look.m.boxes[i];
  const L = b.x1 - b.x0;
  return (
    <g>
      <rect width={L} height={b.w} fill={boxColor(look, b.fill)} />
      <rect x={0.08} y={0.08} width={L - 0.16} height={b.w - 0.16} fill="none" stroke="#000" strokeOpacity={0.25} strokeWidth={0.016} />
      {b.name === "ac" || b.name === "power" ? (
        [0.28, 0.72].map((k) => <g key={k}><circle cx={L * k} cy={b.w / 2} r={0.36} fill="#1c2226" /><circle cx={L * k} cy={b.w / 2} r={0.28} fill="none" stroke="#59636b" strokeWidth={0.03} /><circle cx={L * k} cy={b.w / 2} r={0.14} fill="none" stroke="#59636b" strokeWidth={0.03} /></g>)
      ) : (
        Array.from({ length: Math.floor(L / 0.9) }, (_, k) => <path key={k} d={`M${(k + 0.7) * 0.9} .08V${b.w - 0.08}`} stroke="#000" strokeOpacity={0.22} strokeWidth={0.016} />)
      )}
    </g>
  );
}
