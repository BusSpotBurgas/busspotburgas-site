"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  createAlbumAction,
  deleteAlbumAction,
  renameAlbumAction,
  setCoverFromPhotoAction,
  setWatermarkAction,
  toggleAlbumPhotoAction,
  toggleSavePhotoAction,
} from "@/lib/collect-actions";
import type { Dictionary } from "@/lib/i18n";

type T = Dictionary["collect"];
const pill = "inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold transition disabled:opacity-60";

/** ❤️ „Запази“ – в личния списък „Запазени снимки“ (различно от харесването). */
export function SaveButton({ photoId, saved, t }: { photoId: string; saved: boolean; t: T }) {
  const [on, setOn] = useState(saved);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-pressed={on}
      onClick={() =>
        start(async () => {
          const r = await toggleSavePhotoAction(photoId);
          if ("ok" in r) setOn(r.value);
        })
      }
      className={`${pill} ${on ? "border-scrapped bg-scrapped/10 text-scrapped" : "border-line bg-surface hover:border-scrapped/50"}`}
    >
      {on ? "❤️" : "🤍"} {on ? t.saved : t.save}
    </button>
  );
}

/** 📁 „В албум“ – само за автора: отметки за всеки негов албум + нов албум. */
export function AlbumPicker({ photoId, albums, t }: { photoId: string; albums: { id: number; title: string; has: boolean }[]; t: T }) {
  const [list, setList] = useState(albums);
  const [name, setName] = useState("");
  const [pending, start] = useTransition();
  const [err, setErr] = useState(false);
  return (
    <details className="rounded-card border border-line bg-surface p-4 shadow-card">
      <summary className="cursor-pointer text-sm font-semibold">
        📁 {t.addToAlbum}
        {list.some((a) => a.has) && <span className="ml-2 text-muted">· {list.filter((a) => a.has).map((a) => a.title).join(", ")}</span>}
      </summary>
      <div className="mt-3 space-y-2 text-sm">
        {list.length === 0 && <p className="text-muted">{t.noAlbums}</p>}
        {list.map((a) => (
          <label key={a.id} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={a.has}
              disabled={pending}
              className="size-4 accent-sea-500"
              onChange={() =>
                start(async () => {
                  const r = await toggleAlbumPhotoAction(a.id, photoId);
                  if ("ok" in r) setList((l) => l.map((x) => (x.id === a.id ? { ...x, has: r.value } : x)));
                  else setErr(true);
                })
              }
            />
            {a.title}
          </label>
        ))}
        <form
          className="flex gap-2 pt-1"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            start(async () => {
              const r = await createAlbumAction(name, photoId);
              if ("ok" in r) {
                setList((l) => [{ id: r.value, title: name.trim(), has: true }, ...l]);
                setName("");
              } else setErr(true);
            });
          }}
        >
          <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={t.newAlbumPlaceholder} className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 py-2 outline-none focus:border-sea-400" />
          <button type="submit" disabled={pending || !name.trim()} className="rounded-lg bg-sea-500 px-3 py-2 font-semibold text-white disabled:opacity-50">
            + {t.newAlbum}
          </button>
        </form>
        {err && <p className="text-scrapped">{t.error}</p>}
      </div>
    </details>
  );
}

/** 🖼 „Сложи за корица на профила“ – само за автора. */
export function CoverButton({ photoId, isCover, t }: { photoId: string; isCover: boolean; t: T }) {
  const [on, setOn] = useState(isCover);
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await setCoverFromPhotoAction(on ? null : photoId);
          if ("ok" in r) setOn(Boolean(r.value));
        })
      }
      className={`${pill} ${on ? "border-sea-500 bg-sea-50 text-sea-700" : "border-line bg-surface hover:border-sea-300"}`}
    >
      🖼 {on ? t.isCover : t.setCover}
    </button>
  );
}

const POS = ["tl", "tr", "bl", "br"] as const;
const SIZES = ["s", "m", "l"] as const;

/** Настройка на водния знак – с малък преглед. */
export function WatermarkForm({ initial, name, t }: { initial: { pos: (typeof POS)[number]; size: (typeof SIZES)[number] }; name: string; t: T }) {
  const [pos, setPos] = useState(initial.pos);
  const [size, setSize] = useState(initial.size);
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string>();
  const corner = { tl: "left-2 top-2", tr: "right-2 top-2", bl: "left-2 bottom-2", br: "right-2 bottom-2" }[pos];
  const font = { s: "text-[9px]", m: "text-[12px]", l: "text-[17px]" }[size];
  return (
    <div className="space-y-4">
      <div className="relative aspect-video overflow-hidden rounded-xl bg-gradient-to-br from-sea-600 to-night">
        <span className="absolute inset-0 grid place-items-center text-5xl opacity-40" aria-hidden="true">🚌</span>
        <span className={`absolute ${corner} ${font} font-bold text-white/90 [text-shadow:0_1px_3px_rgba(0,0,0,.7)]`}>© {name} · busspotburgas</span>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">{t.wmPos}</legend>
        <div className="grid grid-cols-2 gap-2">
          {POS.map((p) => (
            <button key={p} type="button" aria-pressed={pos === p} onClick={() => setPos(p)} className={`rounded-xl border px-3 py-2 text-sm font-semibold ${pos === p ? "border-sea-500 bg-sea-500 text-white" : "border-line hover:border-sea-300"}`}>
              {t.wmPosNames[p]}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">{t.wmSize}</legend>
        <div className="grid grid-cols-3 gap-2">
          {SIZES.map((s) => (
            <button key={s} type="button" aria-pressed={size === s} onClick={() => setSize(s)} className={`rounded-xl border px-3 py-2 text-sm font-semibold ${size === s ? "border-sea-500 bg-sea-500 text-white" : "border-line hover:border-sea-300"}`}>
              {t.wmSizeNames[s]}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await setWatermarkAction(pos, size);
              setMsg("ok" in r ? t.wmSaved : t.error);
            })
          }
          className="rounded-xl bg-sea-500 px-5 py-2.5 font-semibold text-white hover:bg-sea-600 disabled:opacity-60"
        >
          {t.wmSave}
        </button>
        {msg && <span className="text-sm text-muted">{msg}</span>}
      </div>
      <p className="text-xs text-muted">{t.wmHint}</p>
    </div>
  );
}

/** Управление на албумите – преименуване и изтриване (страница „Моите албуми“). */
export function AlbumAdmin({ id, title, t }: { id: number; title: string; t: T }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <span className="flex gap-3 text-xs font-semibold">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          const n = prompt(t.rename, title);
          if (n && n.trim() && n !== title) start(async () => { await renameAlbumAction(id, n); router.refresh(); });
        }}
        className="text-sea-600 hover:underline"
      >
        ✎ {t.rename}
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => confirm(t.deleteConfirm) && start(async () => { await deleteAlbumAction(id); router.refresh(); })}
        className="text-scrapped hover:underline"
      >
        🗑 {t.delete}
      </button>
    </span>
  );
}

/** Нов празен албум (страница „Моите албуми“). */
export function NewAlbum({ t }: { t: T }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [pending, start] = useTransition();
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        start(async () => {
          const r = await createAlbumAction(name);
          if ("ok" in r) {
            setName("");
            router.refresh();
          }
        });
      }}
    >
      <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={t.newAlbumPlaceholder} className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3.5 py-2.5 outline-none focus:border-sea-400" />
      <button type="submit" disabled={pending || !name.trim()} className="rounded-xl bg-sea-500 px-4 py-2.5 font-semibold text-white disabled:opacity-50">
        + {t.newAlbum}
      </button>
    </form>
  );
}

/** 🖨 Принтирай / запази като PDF (браузърът предлага „Запази като PDF“). */
export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="rounded-xl border border-line bg-surface px-4 py-2.5 font-semibold hover:border-sea-300">
      {label}
    </button>
  );
}
