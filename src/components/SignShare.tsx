"use client";

import { useState } from "react";
import { composeSign, drawLed, type SignContent } from "@/lib/led";

const ROWS = 16;
const PITCH = 10;
const PAD = 28;
const SPEED = 22;

type T = { image: string; video: string; making: string; failed: string; noVideo: string };

/** Рисува предната табела в рамка, с малък надпис на сайта долу вдясно. */
function frame(ctx: CanvasRenderingContext2D, cols: number, content: SignContent, color: string, offset: number) {
  const W = cols * PITCH + PAD * 2;
  const H = ROWS * PITCH + PAD * 2 + 22;
  ctx.fillStyle = "#1b1c1f";
  ctx.fillRect(0, 0, W, H);
  const { data, scrolling, period } = composeSign(cols, ROWS, content, offset);
  ctx.save();
  ctx.translate(PAD, PAD);
  drawLed(ctx, data, cols, ROWS, color, PITCH);
  ctx.restore();
  ctx.fillStyle = "rgba(255,255,255,.55)";
  ctx.font = "600 14px Arial, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("busspotburgas.netlify.app", W - PAD, H - 14);
  return { scrolling, period };
}

async function deliver(blob: Blob, name: string) {
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] }).catch(() => {});
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** „Сподели табелата“: картинка (PNG) или кратко видео (5–12 сек) на предната табела. */
export function SignShare({ cols, content, color, t, name }: { cols: number; content: SignContent; color: string; t: T; name: string }) {
  const [busy, setBusy] = useState<"" | "img" | "vid">("");
  const [err, setErr] = useState<string>();

  const canvas = () => {
    const c = document.createElement("canvas");
    c.width = cols * PITCH + PAD * 2;
    c.height = ROWS * PITCH + PAD * 2 + 22;
    return c;
  };

  const image = async () => {
    setBusy("img");
    setErr(undefined);
    try {
      const c = canvas();
      frame(c.getContext("2d")!, cols, content, color, -1);
      const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("png"))), "image/png"));
      await deliver(blob, `tabela-${name}.png`);
    } catch {
      setErr(t.failed);
    }
    setBusy("");
  };

  const video = async () => {
    const types = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"];
    const type = typeof MediaRecorder !== "undefined" ? types.find((x) => MediaRecorder.isTypeSupported(x)) : undefined;
    if (!type) return setErr(t.noVideo);
    setBusy("vid");
    setErr(undefined);
    try {
      const c = canvas();
      const ctx = c.getContext("2d")!;
      const first = frame(ctx, cols, content, color, 0);
      // Плъзгаща се табела – един пълен кръг (до 12 сек); неподвижна – 5 сек
      const seconds = first.scrolling ? Math.min(12, Math.max(5, first.period / SPEED)) : 5;
      const stream = c.captureStream(30);
      const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 2_500_000 });
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      const done = new Promise<void>((ok) => (rec.onstop = () => ok()));
      rec.start();
      const t0 = performance.now();
      await new Promise<void>((ok) => {
        const tick = (now: number) => {
          const s = (now - t0) / 1000;
          frame(ctx, cols, content, color, s * SPEED);
          if (s < seconds) requestAnimationFrame(tick);
          else ok();
        };
        requestAnimationFrame(tick);
      });
      rec.stop();
      await done;
      const blob = new Blob(chunks, { type: type.split(";")[0] });
      await deliver(blob, `tabela-${name}.${type.includes("mp4") ? "mp4" : "webm"}`);
    } catch {
      setErr(t.failed);
    }
    setBusy("");
  };

  const btn = "rounded-full border border-line bg-surface px-4 py-2 text-sm font-semibold transition hover:border-sea-300 disabled:opacity-50";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={btn} disabled={!!busy} onClick={image}>
        🖼 {busy === "img" ? t.making : t.image}
      </button>
      <button type="button" className={btn} disabled={!!busy} onClick={video}>
        🎬 {busy === "vid" ? t.making : t.video}
      </button>
      {err && <span className="text-sm text-scrapped">{err}</span>}
    </div>
  );
}
