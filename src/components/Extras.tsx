"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { setAvatarFromPhotoAction, toggleFavoriteAction } from "@/lib/extras-actions";
import { drawLogo } from "./ShareStory";

// ── ⭐ Любима кола ────────────────────────────────────────────────────────

export function FavoriteButton({ fleet, on: initial, t }: { fleet: string; on: boolean; t: { add: string; remove: string } }) {
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-pressed={on}
      title={on ? t.remove : t.add}
      onClick={() => {
        const was = on;
        setOn(!was); // веднага
        start(async () => {
          const r = await toggleFavoriteAction(fleet);
          if (!("ok" in r)) setOn(was);
        });
      }}
      className={`rounded-xl border px-4 py-2.5 font-semibold transition ${on ? "border-[#e9a51b] bg-[#e9a51b]/15 text-ink" : "border-line bg-surface hover:border-sea-300"}`}
    >
      {on ? "★" : "☆"} <span className="text-sm">{on ? t.remove : t.add}</span>
    </button>
  );
}

// ── Аватар от моя снимка ──────────────────────────────────────────────────

export function AvatarPicker({
  photos,
  current,
  thumbBase,
  t,
}: {
  photos: { id: string; fleet: string }[];
  current: string | null;
  thumbBase: string;
  t: { title: string; lead: string; none: string; remove: string; saved: string; error: string };
}) {
  const router = useRouter();
  const [sel, setSel] = useState(current);
  const [msg, setMsg] = useState<string>();
  const [pending, start] = useTransition();
  const pick = (id: string | null) =>
    start(async () => {
      const r = await setAvatarFromPhotoAction(id);
      if ("ok" in r) {
        setSel(r.value);
        setMsg(t.saved);
        router.refresh();
      } else setMsg(t.error);
    });
  return (
    <section className="space-y-3 rounded-card border border-line bg-surface p-5 shadow-card">
      <h2 className="font-display text-lg font-bold">🖼 {t.title}</h2>
      <p className="text-sm text-muted">{t.lead}</p>
      {photos.length === 0 ? (
        <p className="text-sm text-muted">{t.none}</p>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {photos.map((p) => {
            const url = `${thumbBase}/${p.id}/thumb`;
            const active = sel === url;
            return (
              <button
                key={p.id}
                type="button"
                disabled={pending}
                onClick={() => pick(p.id)}
                className={`relative overflow-hidden rounded-xl border-2 transition ${active ? "border-sea-500 ring-2 ring-sea-200" : "border-transparent hover:border-sea-300"}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt="" className="aspect-square w-full object-cover" loading="lazy" />
                <span className="num absolute left-1 top-1 rounded bg-white px-1 text-[11px] font-bold text-[#0F1B26]">{p.fleet}</span>
                {active && <span className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-sea-500 text-xs text-white">✓</span>}
              </button>
            );
          })}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {sel && (
          <button type="button" disabled={pending} onClick={() => pick(null)} className="text-sm font-semibold text-scrapped hover:underline">
            {t.remove}
          </button>
        )}
        {msg && <span className="text-sm">{msg}</span>}
      </div>
    </section>
  );
}

// ── Картинка на профила за Instagram / TikTok ─────────────────────────────

type CardData = {
  name: string;
  avatar: string | null;
  rank: string;
  points: number;
  collected: number;
  total: number;
  badges: number;
  labels: { points: string; vehicles: string; badges: string; collection: string; share: string; making: string; failed: string };
};

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((ok, fail) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => ok(img);
    img.onerror = fail;
    img.src = src;
  });
}

async function makeCard(d: CardData) {
  const W = 1080, H = 1920, SEA = "#0B6FA4";
  const css = getComputedStyle(document.documentElement);
  const display = css.getPropertyValue("--font-unbounded").trim() || "sans-serif";
  const body = css.getPropertyValue("--font-inter").trim() || "sans-serif";
  await document.fonts.ready;
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d")!;
  const g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#0B6FA4");
  g.addColorStop(1, "#06283d");
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  // декоративни кръгове
  c.fillStyle = "rgba(255,255,255,.05)";
  c.beginPath(); c.arc(W - 80, 260, 320, 0, 7); c.fill();
  c.beginPath(); c.arc(120, H - 220, 260, 0, 7); c.fill();

  // Лого
  const ls = 96;
  c.font = `800 56px ${display}`;
  const tw = c.measureText("busspotburgas").width;
  const lx = (W - (ls + 24 + tw)) / 2;
  drawLogo(c, lx, 130, ls);
  c.textBaseline = "middle";
  c.textAlign = "left";
  c.fillStyle = "#fff";
  c.fillText("busspot", lx + ls + 24, 130 + ls / 2 + 3);
  c.fillStyle = "#5BC0EB";
  c.fillText("burgas", lx + ls + 24 + c.measureText("busspot").width, 130 + ls / 2 + 3);

  // Аватар
  const ax = W / 2, ay = 520, ar = 170;
  c.save();
  c.beginPath(); c.arc(ax, ay, ar + 14, 0, 7); c.fillStyle = "#fff"; c.fill();
  c.beginPath(); c.arc(ax, ay, ar, 0, 7); c.clip();
  let drawn = false;
  if (d.avatar) {
    try {
      const img = await loadImage(d.avatar);
      const k = Math.max((ar * 2) / img.width, (ar * 2) / img.height);
      c.drawImage(img, ax - (img.width * k) / 2, ay - (img.height * k) / 2, img.width * k, img.height * k);
      drawn = true;
    } catch {}
  }
  if (!drawn) {
    c.fillStyle = "#D6ECF8"; c.fillRect(ax - ar, ay - ar, ar * 2, ar * 2);
    c.fillStyle = SEA; c.textAlign = "center"; c.font = `800 160px ${display}`;
    c.fillText((d.name.trim()[0] ?? "?").toUpperCase(), ax, ay + 8);
  }
  c.restore();

  // Име и ранг
  c.textAlign = "center";
  c.fillStyle = "#fff";
  c.font = `800 84px ${display}`;
  c.fillText(d.name, W / 2, 820, W - 120);
  c.font = `700 44px ${body}`;
  const rw = c.measureText(d.rank).width + 80;
  c.fillStyle = "#e9a51b";
  c.beginPath(); c.roundRect((W - rw) / 2, 885, rw, 80, 40); c.fill();
  c.fillStyle = "#1b1200";
  c.fillText(d.rank, W / 2, 927);

  // Три числа
  const stats: [string, string][] = [
    [String(d.points), d.labels.points],
    [String(d.collected), d.labels.vehicles],
    [String(d.badges), d.labels.badges],
  ];
  stats.forEach(([n, l], i) => {
    const x = 70 + i * 323, y = 1050, w = 293, h = 250;
    c.fillStyle = "rgba(255,255,255,.1)";
    c.beginPath(); c.roundRect(x, y, w, h, 36); c.fill();
    c.fillStyle = "#fff";
    c.font = `800 92px ${display}`;
    c.fillText(n, x + w / 2, y + 105, w - 30);
    c.fillStyle = "rgba(255,255,255,.75)";
    c.font = `600 36px ${body}`;
    c.fillText(l, x + w / 2, y + 195, w - 30);
  });

  // Колекция – лента с процент
  const pct = d.total ? Math.min(1, d.collected / d.total) : 0;
  c.fillStyle = "rgba(255,255,255,.85)";
  c.font = `700 42px ${body}`;
  c.fillText(`${d.labels.collection}: ${d.collected} / ${d.total} (${Math.round(pct * 100)}%)`, W / 2, 1400, W - 120);
  c.fillStyle = "rgba(255,255,255,.15)";
  c.beginPath(); c.roundRect(110, 1450, W - 220, 44, 22); c.fill();
  c.fillStyle = "#5BC0EB";
  c.beginPath(); c.roundRect(110, 1450, Math.max(44, (W - 220) * pct), 44, 22); c.fill();

  c.fillStyle = "rgba(255,255,255,.7)";
  c.font = `600 40px ${body}`;
  c.fillText("busspotburgas.netlify.app", W / 2, H - 150);
  return new Promise<Blob>((ok, fail) => cv.toBlob((b) => (b ? ok(b) : fail(new Error("blob"))), "image/png"));
}

export function ProfileShare(d: CardData) {
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  return (
    <button
      type="button"
      disabled={state === "busy"}
      onClick={async () => {
        setState("busy");
        try {
          const blob = await makeCard(d);
          const file = new File([blob], `busspotburgas-${d.name}.png`, { type: "image/png" });
          if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] }).catch(() => {});
          else {
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = file.name;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 5000);
          }
          setState("idle");
        } catch (e) {
          console.error(e);
          setState("error");
        }
      }}
      className="rounded-xl bg-gradient-to-r from-[#F58529] via-[#DD2A7B] to-[#8134AF] px-4 py-2.5 text-sm font-semibold text-white shadow-card disabled:opacity-60"
    >
      📤 {state === "busy" ? d.labels.making : state === "error" ? d.labels.failed : d.labels.share}
    </button>
  );
}

// ── Приложение на телефона (PWA) ──────────────────────────────────────────

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export function InstallApp({ t }: { t: { install: string; installed: string; iosTitle: string; iosSteps: string; close: string } }) {
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [mode, setMode] = useState<"hidden" | "prompt" | "ios" | "installed">("hidden");
  const [help, setHelp] = useState(false);
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (standalone) setMode("installed");
    else if (ios) setMode("ios");
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as BIPEvent);
      setMode("prompt");
    };
    const onInstalled = () => setMode("installed");
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  if (mode === "hidden" || mode === "installed") return null;
  return (
    <>
      <button
        type="button"
        onClick={async () => {
          if (mode === "ios") return setHelp(true);
          if (!evt) return;
          await evt.prompt();
          const r = await evt.userChoice;
          if (r.outcome === "accepted") setMode("installed");
          setEvt(null);
        }}
        className="inline-flex items-center gap-1.5 font-semibold text-sea-600 hover:underline"
      >
        📲 {t.install}
      </button>
      {help && (
        <div role="dialog" className="fixed inset-0 z-50 grid place-items-end bg-black/50 p-4 sm:place-items-center" onClick={() => setHelp(false)}>
          <div className="w-full max-w-sm space-y-3 rounded-card bg-surface p-5 text-ink shadow-lift" onClick={(e) => e.stopPropagation()}>
            <p className="font-display text-lg font-bold">📲 {t.iosTitle}</p>
            <p className="whitespace-pre-line text-sm">{t.iosSteps}</p>
            <button type="button" onClick={() => setHelp(false)} className="w-full rounded-xl bg-sea-500 py-2.5 font-semibold text-white">
              {t.close}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

// ── Тъмен режим ──────────────────────────────────────────────────────────

export function ThemeToggle({ label, always }: { label: string; always?: boolean }) {
  const [dark, setDark] = useState<boolean | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDark(document.documentElement.classList.contains("dark"));
  }, []);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => {
        const next = !document.documentElement.classList.contains("dark");
        document.documentElement.classList.toggle("dark", next);
        try {
          localStorage.setItem("theme", next ? "dark" : "light");
        } catch {}
        setDark(next);
      }}
      className={`${always ? "grid" : "hidden min-[350px]:grid"} size-8 place-items-center rounded-full text-base hover:bg-sea-50 min-[400px]:size-9 min-[400px]:text-lg`}
    >
      <span aria-hidden="true">{dark ? "☀️" : "🌙"}</span>
    </button>
  );
}
