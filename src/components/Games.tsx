"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { duelVoteAction } from "@/lib/extras-actions";

type P = { id: string; user: string | null; fleet: string; model: string };
type M = { id: string; name: string };
type DuelRow = { photo_id: string; wins: number; games: number; fleet: string };
export type GamesT = {
  tabs: { model: string; number: string; duel: string; detail: string };
  notEnough: string;
  score: string;
  streak: string;
  best: string;
  right: string;
  wrong: string;
  next: string;
  model: { hint: string };
  number: { hint: string; points: string; time: string };
  detail: { hint: string; more: string; points: string };
  duel: { hint: string; skip: string; thanks: string; week: string; all: string; empty: string; wins: string; rateLimit: string; error: string; noMore: string };
};

const rnd = <X,>(a: X[]) => a[Math.floor(Math.random() * a.length)];
function shuffle<X>(a: X[]) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

function useBest(key: string) {
  const [best, setBest] = useState(0);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setBest(Number(localStorage.getItem(key) ?? 0));
    } catch {}
  }, [key]);
  const save = (v: number) => {
    if (v <= best) return;
    setBest(v);
    try {
      localStorage.setItem(key, String(v));
    } catch {}
  };
  return [best, save] as const;
}

function Score({ ok, all, streak, best, t }: { ok: number; all: number; streak: number; best: number; t: GamesT }) {
  return (
    <p className="text-sm text-muted">
      {t.score}: <b className="text-ink">{ok}/{all}</b> · {t.streak}: <b className="text-ink">{streak}</b> · {t.best}: <b className="text-ink">{best}</b>
    </p>
  );
}

function Options({ options, correct, picked, onPick, label }: { options: string[]; correct: string; picked: string | null; onPick: (x: string) => void; label: (x: string) => string }) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {options.map((o) => {
        const state = !picked ? "" : o === correct ? "border-[#2fae4e] bg-[#2fae4e]/15" : o === picked ? "border-scrapped bg-scrapped/10" : "opacity-60";
        return (
          <button
            key={o}
            type="button"
            disabled={!!picked}
            onClick={() => onPick(o)}
            className={`min-w-0 truncate rounded-xl border-2 border-line bg-canvas px-3 py-3 font-bold transition hover:border-sea-300 ${state}`}
          >
            {label(o)}
          </button>
        );
      })}
    </div>
  );
}

// ── Къде е автобусът на снимката? ───────────────────────────────────────
const ZOOM = 3.2;

/**
 * Намира парче от снимката, на което има автобус (а не дървета или небе):
 * снимката се смалява до ~160 точки и всяко възможно парче получава точки за
 * ръбове (прозорци, номера, врати) и цветове на автобус (бяло, тъмносиньо, черни стъкла),
 * а губи точки за зелено (дървета) и гладко светлосиньо (небе). Връща позиция за backgroundPosition.
 */
async function busSpot(src: string): Promise<{ x: number; y: number }> {
  const fallback = { x: 35 + Math.random() * 30, y: 50 + Math.random() * 20 };
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = src;
    await img.decode();
    const W = 160;
    const H = Math.max(40, Math.round((W * img.naturalHeight) / img.naturalWidth));
    const cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    if (!ctx) return fallback;
    ctx.drawImage(img, 0, 0, W, H);
    const px = ctx.getImageData(0, 0, W, H).data;
    const lum = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) lum[i] = 0.3 * px[i * 4] + 0.59 * px[i * 4 + 1] + 0.11 * px[i * 4 + 2];
    const GX = new Float32Array(W * H);
    const GY = new Float32Array(W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        GX[i] = x < W - 1 ? Math.abs(lum[i] - lum[i + 1]) : 0;
        GY[i] = y < H - 1 ? Math.abs(lum[i] - lum[i + W]) : 0;
      }
    // права линия: един и същ ръб продължава 4 точки (прозорци, врати, номера – не клони)
    const lineAt = (x: number, y: number) => {
      const i = y * W + x;
      const h = x < W - 4 && GY[i] > 12 && GY[i + 1] > 12 && GY[i + 2] > 12 && GY[i + 3] > 12;
      const v = y < H - 4 && GX[i] > 12 && GX[i + W] > 12 && GX[i + 2 * W] > 12 && GX[i + 3 * W] > 12;
      return h || v ? 1 : 0;
    };
    // точки за всеки пиксел + сбор по правоъгълници (интегрално изображение)
    const S = new Float64Array((W + 1) * (H + 1));
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const [r, g, b] = [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]];
        const L = lum[i];
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        const gx = GX[i];
        const gy = GY[i];
        const edge = gx + gy;
        // клони и листа: ръбове едновременно във всички посоки (автобусът – прави линии)
        const texture = Math.min(gx, gy) > 9 ? 1 : 0;
        const green = g > r + 12 && g > b + 4 && sat > 22 ? 1 : 0;
        // небе: светло и гладко (синьо, сиво или облачно бяло)
        const sky = L > 135 && edge < 5 ? (b > r + 10 ? 1.3 : 0.9) : 0;
        // боята на автобуса: тъмносиньо или тъмните стъкла (бялото не – прилича на небе)
        const bus = (b > r + 35 && L > 20 && L < 120) || L < 35 ? 1 : 0;
        const v = Math.min(edge, 60) / 60 + lineAt(x, y) * 2.2 + bus * 0.9 - green * 2.2 - sky - texture * 1.6;
        S[(y + 1) * (W + 1) + x + 1] = v + S[y * (W + 1) + x + 1] + S[(y + 1) * (W + 1) + x] - S[y * (W + 1) + x];
      }
    // каква част от снимката се вижда при увеличение ZOOM в кутия 16:9
    const fw = 1 / ZOOM;
    const fh = Math.min(1, ((9 / 16) * (img.naturalWidth / img.naturalHeight)) / ZOOM);
    const ww = Math.max(4, Math.round(W * fw));
    const wh = Math.max(3, Math.round(H * fh));
    const cands: { s: number; L: number; T: number }[] = [];
    for (let T = 0; T + wh <= H; T += 3)
      for (let L = 0; L + ww <= W; L += 4) {
        const sum = S[(T + wh) * (W + 1) + L + ww] - S[T * (W + 1) + L + ww] - S[(T + wh) * (W + 1) + L] + S[T * (W + 1) + L];
        // лек превес за средата (там обикновено е автобусът)
        const cx = (L + ww / 2) / W - 0.5;
        const cy = (T + wh / 2) / H - 0.55;
        // горната третина обикновено е небе и клони
        const high = (T + wh / 2) / H < 0.36 ? 0.7 : 0;
        cands.push({ s: sum / (ww * wh) - Math.abs(cx) * 0.35 - Math.abs(cy) * 0.9 - high, L, T });
      }
    if (!cands.length) return fallback;
    cands.sort((a, b) => b.s - a.s);
    // случайно от най-добрите (различни места) – за да не е винаги едно и също парче
    const best = cands[0].s;
    const top = cands
      .filter((c, i) => i === 0 || cands.slice(0, i).every((d) => Math.abs(d.L - c.L) > ww / 3 || Math.abs(d.T - c.T) > wh / 3))
      .slice(0, 2)
      .filter((c) => c.s >= best - Math.abs(best) * 0.12);
    const c = top[Math.floor(Math.random() * top.length)];
    const toPct = (start: number, size: number, total: number) => (total - size <= 0 ? 50 : (start / (total - size)) * 100);
    return { x: toPct(c.L, ww, W), y: toPct(c.T, wh, H) };
  } catch {
    return fallback;
  }
}

// ── Кой модел е това? ────────────────────────────────────────────────────

function ModelQuiz({ photos, models, base, t }: { photos: P[]; models: M[]; base: string; t: GamesT }) {
  const name = (id: string) => models.find((m) => m.id === id)?.name ?? id;
  const usable = useMemo(() => models.filter((m) => photos.some((p) => p.model === m.id)), [models, photos]);
  const [q, setQ] = useState<{ p: P; options: string[]; x: number | null; y: number | null } | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [s, setS] = useState({ ok: 0, all: 0, streak: 0 });
  const [best, saveBest] = useBest("game-model-best");
  const reqId = useRef(0);
  const next = () => {
    const p = rnd(photos);
    const others = shuffle(models.filter((m) => m.id !== p.model)).slice(0, 3).map((m) => m.id);
    // Част от снимката, увеличена 3,2 пъти – там, където е автобусът (не дървета/небе)
    setQ({ p, options: shuffle([p.model, ...others]), x: null, y: null });
    setPicked(null);
    const id = ++reqId.current;
    busSpot(`${base}/${p.id}/display`).then((spot) => {
      if (id === reqId.current) setQ((cur) => (cur && cur.p.id === p.id ? { ...cur, ...spot } : cur));
    });
  };
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    next();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!q || usable.length < 2) return <p className="text-muted">{t.notEnough}</p>;
  const ok = picked === q.p.model;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm text-muted">{t.model.hint}</p>
        <Score ok={s.ok} all={s.all} streak={s.streak} best={best} t={t} />
      </div>
      {q.x === null && !picked ? (
        // докато се намери автобусът на снимката – нищо не издаваме
        <div className="grid aspect-video w-full animate-pulse place-items-center rounded-card bg-night text-3xl" aria-label="…">🔍</div>
      ) : (
        <div
          className="aspect-video w-full overflow-hidden rounded-card bg-night bg-no-repeat transition-all duration-700"
          style={{
            backgroundImage: `url(${base}/${q.p.id}/display)`,
            backgroundSize: picked ? "cover" : `${ZOOM * 100}%`,
            backgroundPosition: picked ? "center" : `${q.x}% ${q.y}%`,
          }}
          role="img"
          aria-label="?"
        />
      )}
      <Options
        options={q.options}
        correct={q.p.model}
        picked={picked}
        label={name}
        onPick={(o) => {
          setPicked(o);
          const good = o === q.p.model;
          setS((x) => {
            const streak = good ? x.streak + 1 : 0;
            saveBest(streak);
            return { ok: x.ok + (good ? 1 : 0), all: x.all + 1, streak };
          });
        }}
      />
      {picked && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className={`font-semibold ${ok ? "text-[#2fae4e]" : "text-scrapped"}`}>
            {ok ? t.right : t.wrong.replace("{x}", name(q.p.model))} · <span className="num">{q.p.fleet}</span>
          </p>
          <button type="button" onClick={next} className="rounded-lg bg-sea-500 px-4 py-2 font-semibold text-white hover:bg-sea-600">
            {t.next} →
          </button>
        </div>
      )}
    </div>
  );
}

// ── Отгатни номера: снимката започва размазана и се изяснява ───────────

const SECONDS = 12;

function NumberQuiz({ photos, base, t }: { photos: P[]; base: string; t: GamesT }) {
  const [q, setQ] = useState<{ p: P; options: string[] } | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [left, setLeft] = useState(SECONDS);
  const [gain, setGain] = useState(0);
  const [s, setS] = useState({ ok: 0, all: 0, streak: 0, points: 0 });
  const [best, saveBest] = useBest("game-number-best");
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const fleets = useMemo(() => [...new Set(photos.map((p) => p.fleet))], [photos]);

  const next = () => {
    const p = rnd(photos);
    // Грешните отговори – по възможност от същия модел (иначе е лесно)
    const same = [...new Set(photos.filter((x) => x.model === p.model && x.fleet !== p.fleet).map((x) => x.fleet))];
    const pool = same.length >= 3 ? same : fleets.filter((f) => f !== p.fleet);
    setQ({ p, options: shuffle([p.fleet, ...shuffle(pool).slice(0, 3)]) });
    setPicked(null);
    setLeft(SECONDS);
  };
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    next();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!q || picked) return;
    timer.current = setInterval(() => setLeft((x) => Math.max(0, x - 0.1)), 100);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [q, picked]);

  if (!q || fleets.length < 4) return <p className="text-muted">{t.notEnough}</p>;
  const blur = picked ? 0 : Math.round((left / SECONDS) * 22);
  const ok = picked === q.p.fleet;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm text-muted">{t.number.hint}</p>
        <p className="text-sm text-muted">
          {t.number.points}: <b className="text-ink">{s.points}</b> · {t.streak}: <b className="text-ink">{s.streak}</b> · {t.best}: <b className="text-ink">{best}</b>
        </p>
      </div>
      <div className="relative overflow-hidden rounded-card bg-night">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`${base}/${q.p.id}/display`} alt="" className="aspect-video w-full scale-110 object-cover transition-[filter] duration-100" style={{ filter: `blur(${blur}px)` }} />
        {!picked && (
          <span className="absolute right-3 top-3 rounded-full bg-black/60 px-3 py-1 text-sm font-bold text-white">
            ⏱ {left.toFixed(1)} {t.number.time}
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {q.options.map((o) => {
          const state = !picked ? "" : o === q.p.fleet ? "border-[#2fae4e] bg-[#2fae4e]/15" : o === picked ? "border-scrapped bg-scrapped/10" : "opacity-60";
          return (
            <button
              key={o}
              type="button"
              disabled={!!picked}
              onClick={() => {
                setPicked(o);
                const good = o === q.p.fleet;
                const gained = good ? Math.max(1, Math.round(left * 10)) : 0;
                setGain(gained);
                setS((x) => {
                  const streak = good ? x.streak + 1 : 0;
                  const points = x.points + gained;
                  saveBest(points);
                  return { ok: x.ok + (good ? 1 : 0), all: x.all + 1, streak, points };
                });
              }}
              className={`num rounded-xl border-2 border-line bg-canvas py-3 text-2xl font-extrabold transition hover:border-sea-300 ${state}`}
            >
              {o}
            </button>
          );
        })}
      </div>
      {picked && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className={`font-semibold ${ok ? "text-[#2fae4e]" : "text-scrapped"}`}>
            {ok ? `${t.right} +${gain}` : t.wrong.replace("{x}", q.p.fleet)}
          </p>
          <button type="button" onClick={next} className="rounded-lg bg-sea-500 px-4 py-2 font-semibold text-white hover:bg-sea-600">
            {t.next} →
          </button>
        </div>
      )}
    </div>
  );
}

// ── Познай колата по детайл ─────────────────────────────────────────────
// Вижда се само увеличено парче от автобуса (без номера). „Покажи още“ отдалечава – но носи по-малко точки.
const STEPS = [3.4, 2.3, 1.5, 1];
const STEP_POINTS = [40, 25, 12, 5];

function DetailQuiz({ photos, base, t }: { photos: P[]; base: string; t: GamesT }) {
  const [q, setQ] = useState<{ p: P; options: string[]; x: number; y: number } | null>(null);
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [s, setS] = useState({ ok: 0, all: 0, streak: 0, points: 0 });
  const [best, saveBest] = useBest("game-detail-best");
  const fleets = useMemo(() => [...new Set(photos.map((p) => p.fleet))], [photos]);

  const next = async () => {
    const p = rnd(photos);
    const same = [...new Set(photos.filter((x) => x.model === p.model && x.fleet !== p.fleet).map((x) => x.fleet))];
    const pool = same.length >= 3 ? same : fleets.filter((f) => f !== p.fleet);
    const spot = await busSpot(`${base}/${p.id}/display`);
    setQ({ p, options: shuffle([p.fleet, ...shuffle(pool).slice(0, 3)]), x: spot.x, y: spot.y });
    setStep(0);
    setPicked(null);
  };
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    next();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!q || fleets.length < 4) return <p className="text-muted">{t.notEnough}</p>;
  const zoom = picked ? 1 : STEPS[step];
  const ok = picked === q.p.fleet;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm text-muted">{t.detail.hint}</p>
        <p className="text-sm text-muted">
          {t.detail.points}: <b className="text-ink">{s.points}</b> · {t.streak}: <b className="text-ink">{s.streak}</b> · {t.best}: <b className="text-ink">{best}</b>
        </p>
      </div>
      <div
        className="aspect-video w-full rounded-card bg-night bg-no-repeat transition-[background-size] duration-500"
        style={{ backgroundImage: `url(${base}/${q.p.id}/display)`, backgroundSize: `${zoom * 100}%`, backgroundPosition: `${q.x}% ${q.y}%` }}
        role="img"
        aria-label={t.tabs.detail}
      />
      {!picked && step < STEPS.length - 1 && (
        <button type="button" onClick={() => setStep(step + 1)} className="rounded-lg border border-line px-4 py-2 text-sm font-semibold hover:border-sea-300">
          🔍 {t.detail.more} ({STEP_POINTS[step + 1]})
        </button>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {q.options.map((o) => {
          const state = !picked ? "" : o === q.p.fleet ? "border-[#2fae4e] bg-[#2fae4e]/15" : o === picked ? "border-scrapped bg-scrapped/10" : "opacity-60";
          return (
            <button
              key={o}
              type="button"
              disabled={!!picked}
              onClick={() => {
                setPicked(o);
                const good = o === q.p.fleet;
                const gained = good ? STEP_POINTS[step] : 0;
                setS((x) => {
                  const points = x.points + gained;
                  saveBest(points);
                  return { ok: x.ok + (good ? 1 : 0), all: x.all + 1, streak: good ? x.streak + 1 : 0, points };
                });
              }}
              className={`num rounded-xl border-2 border-line bg-canvas py-3 text-2xl font-extrabold transition hover:border-sea-300 ${state}`}
            >
              {o}
            </button>
          );
        })}
      </div>
      {picked && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className={`font-semibold ${ok ? "text-[#2fae4e]" : "text-scrapped"}`}>{ok ? `${t.right} +${STEP_POINTS[step]}` : t.wrong.replace("{x}", q.p.fleet)}</p>
          <button type="button" onClick={next} className="rounded-lg bg-sea-500 px-4 py-2 font-semibold text-white hover:bg-sea-600">
            {t.next} →
          </button>
        </div>
      )}
    </div>
  );
}

// ── Дуел на снимки ──────────────────────────────────────────────────────

function Duel({ photos, uid, base, lang, top, t }: { photos: P[]; uid: string; base: string; lang: string; top: { week: DuelRow[]; all: DuelRow[] }; t: GamesT }) {
  const pool = useMemo(() => photos.filter((p) => p.user !== uid), [photos, uid]);
  const seen = useRef(new Set<string>());
  const [pair, setPair] = useState<[P, P] | null>(null);
  const [msg, setMsg] = useState<string>();
  const [count, setCount] = useState(0);
  const [pending, start] = useTransition();
  const [board, setBoard] = useState<"week" | "all">("week");

  const next = () => {
    for (let i = 0; i < 60; i++) {
      const [a, b] = shuffle(pool).slice(0, 2);
      if (!a || !b || a.id === b.id) break;
      const key = [a.id, b.id].sort().join("|");
      if (seen.current.has(key)) continue;
      seen.current.add(key);
      setPair([a, b]);
      return;
    }
    // Случайното търсене не намери – проверяваме всички двойки една по една
    for (let i = 0; i < pool.length; i++)
      for (let j = i + 1; j < pool.length; j++) {
        const key = [pool[i].id, pool[j].id].sort().join("|");
        if (seen.current.has(key)) continue;
        seen.current.add(key);
        setPair(Math.random() < 0.5 ? [pool[i], pool[j]] : [pool[j], pool[i]]);
        return;
      }
    setPair(null);
    setMsg(t.duel.noMore);
  };
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    next();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (pool.length < 2) return <p className="text-muted">{t.notEnough}</p>;
  const rows = top[board];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm text-muted">{t.duel.hint}</p>
        {count > 0 && <p className="text-sm font-semibold">🗳 {count} · {t.duel.thanks}</p>}
      </div>
      {pair && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {pair.map((p, i) => (
            <button
              key={p.id}
              type="button"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await duelVoteAction(p.id, pair[1 - i].id);
                  if ("ok" in r || r.error === "dup") {
                    setCount((c) => c + 1);
                    setMsg(undefined);
                    next();
                  } else setMsg(r.error === "rate_limit" ? t.duel.rateLimit : t.duel.error);
                })
              }
              className="group relative overflow-hidden rounded-card border-2 border-line transition hover:-translate-y-0.5 hover:border-sea-400 disabled:opacity-60"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`${base}/${p.id}/display`} alt="" className="aspect-video w-full object-cover" />
              <span className="num absolute left-2 top-2 rounded bg-white px-1.5 text-sm font-bold text-[#0F1B26]">{p.fleet}</span>
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 text-center font-bold text-white opacity-0 transition group-hover:opacity-100">
                ❤️ {i === 0 ? "←" : "→"}
              </span>
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {pair && (
          <button type="button" disabled={pending} onClick={next} className="text-sm font-semibold text-muted hover:text-ink">
            {t.duel.skip} →
          </button>
        )}
        {msg && <span className="text-sm">{msg}</span>}
      </div>

      <section className="rounded-card border border-line bg-surface p-4 shadow-card">
        <div className="mb-3 flex flex-wrap gap-2">
          {(["week", "all"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setBoard(k)}
              className={`rounded-full px-3 py-1 text-sm font-semibold ${board === k ? "bg-sea-500 text-white" : "border border-line bg-canvas"}`}
            >
              🏆 {t.duel[k]}
            </button>
          ))}
        </div>
        {rows.length === 0 ? (
          <p className="text-sm text-muted">{t.duel.empty}</p>
        ) : (
          <ol className="space-y-2">
            {rows.map((r, i) => (
              <li key={r.photo_id}>
                <Link href={`/${lang}/photo/${r.photo_id}`} className="flex items-center gap-3 rounded-xl p-1.5 hover:bg-canvas">
                  <span className="w-6 text-center font-display font-bold">{i + 1}</span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`${base}/${r.photo_id}/thumb`} alt="" className="h-12 w-20 shrink-0 rounded-lg object-cover" loading="lazy" />
                  <span className="num font-bold">{r.fleet}</span>
                  <span className="ml-auto text-sm text-muted">
                    {r.wins}/{r.games} {t.duel.wins} · {Math.round((r.wins / r.games) * 100)}%
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

export function Games({ photos, models, uid, base, lang, top, t }: { photos: P[]; models: M[]; uid: string; base: string; lang: string; top: { week: DuelRow[]; all: DuelRow[] }; t: GamesT }) {
  const [tab, setTab] = useState<"model" | "number" | "detail" | "duel">("model");
  const tabCls = (on: boolean) => `rounded-full px-4 py-2 text-sm font-semibold transition ${on ? "bg-sea-500 text-white" : "border border-line bg-surface hover:border-sea-300"}`;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={tabCls(tab === "model")} onClick={() => setTab("model")}>🔍 {t.tabs.model}</button>
        <button type="button" className={tabCls(tab === "number")} onClick={() => setTab("number")}>🔢 {t.tabs.number}</button>
        <button type="button" className={tabCls(tab === "detail")} onClick={() => setTab("detail")}>🕵️ {t.tabs.detail}</button>
        <button type="button" className={tabCls(tab === "duel")} onClick={() => setTab("duel")}>⚔️ {t.tabs.duel}</button>
      </div>
      <div className="rounded-card border border-line bg-surface p-4 shadow-card">
        {photos.length === 0 ? (
          <p className="text-muted">{t.notEnough}</p>
        ) : tab === "model" ? (
          <ModelQuiz photos={photos} models={models} base={base} t={t} />
        ) : tab === "number" ? (
          <NumberQuiz photos={photos} base={base} t={t} />
        ) : tab === "detail" ? (
          <DetailQuiz photos={photos} base={base} t={t} />
        ) : (
          <Duel photos={photos} uid={uid} base={base} lang={lang} top={top} t={t} />
        )}
      </div>
    </div>
  );
}
