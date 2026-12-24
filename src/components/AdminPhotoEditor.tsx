"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Dictionary } from "@/lib/i18n";
import { adminEditPhotoAction, type AdminPhotoEdit } from "@/lib/photo-actions";
import { PHOTO_KINDS, sofiaDay } from "@/lib/photo-shared";
import { AdField } from "./AdInput";
import { MapPicker } from "./MapPicker";
import { FormError } from "./ui";

type T = Pick<Dictionary, "queue" | "kinds" | "upload">;

const field = "w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-sea-400";

/** Админът поправя данните на снимка (номер, линия, вид, място, реклама, описание) – в опашката или публикувана. */
export function AdminPhotoEditor({ id, initial, t, ads = [], onDone }: { id: string; initial: AdminPhotoEdit; t: T; ads?: string[]; onDone?: () => void }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string>();
  const [ok, setOk] = useState(false);
  const set = (k: keyof AdminPhotoEdit) => (e: { target: { value: string } }) => {
    setOk(false);
    setV({ ...v, [k]: k === "fleet" ? e.target.value.replace(/\D/g, "").slice(0, 6) : e.target.value });
  };

  const save = () => {
    setErr(undefined);
    start(async () => {
      const r = await adminEditPhotoAction(id, v).catch(() => ({ error: "generic" }) as { ok?: boolean; error?: string });
      if (r.ok) {
        setOk(true);
        router.refresh();
        onDone?.();
      } else setErr(t.upload.errors[r.error as keyof typeof t.upload.errors] ?? t.upload.errors.generic);
    });
  };

  const label = (text: string, el: React.ReactNode) => (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-muted">{text}</span>
      {el}
    </label>
  );

  return (
    <div className="space-y-2 rounded-xl bg-canvas p-3 text-sm">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {label(t.upload.vehicle, <input value={v.fleet} onChange={set("fleet")} inputMode="numeric" className={`${field} num`} />)}
        {label(t.upload.line, <input value={v.line} maxLength={12} onChange={set("line")} className={field} />)}
        {label(
          t.upload.kind,
          <select value={v.kind} onChange={set("kind")} className={field}>
            {PHOTO_KINDS.map((k) => (
              <option key={k} value={k}>
                {t.kinds[k]}
              </option>
            ))}
          </select>
        )}
        {label(t.upload.place, <input value={v.place} maxLength={80} onChange={set("place")} className={field} />)}
      </div>
      <AdField
        ad={v.ad}
        noAd={v.noAd}
        onChange={(a) => {
          setOk(false);
          setV((x) => ({ ...x, ...a }));
        }}
        ads={ads}
        t={t.upload}
        className={field}
      />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {label(`📅 ${t.upload.shotOn}`, <input type="date" value={v.shotOn} min="2000-01-01" max={sofiaDay()} onChange={set("shotOn")} className={field} />)}
        {label(`🚌 ${t.upload.alsoEdit}`, <input value={v.also} inputMode="numeric" onChange={(e) => set("also")({ target: { value: e.target.value.replace(/[^\d,\s]/g, "") } })} className={`${field} num`} />)}
      </div>
      <details className="rounded-lg border border-line bg-surface p-2" open={v.lat != null}>
        <summary className="cursor-pointer text-xs font-medium text-muted">📍 {t.upload.pin}{v.lat != null ? " ✓" : ""}</summary>
        <div className="mt-2">
          <MapPicker value={v.lat != null && v.lon != null ? { lat: v.lat, lon: v.lon } : null} onChange={(pt) => { setOk(false); setV((x) => ({ ...x, lat: pt?.lat ?? null, lon: pt?.lon ?? null })); }} clearLabel={t.upload.pinClear} />
        </div>
      </details>
      {label(t.upload.description, <textarea value={v.description} maxLength={500} rows={2} onChange={set("description")} className={field} />)}
      <div className="flex items-center gap-3">
        <button type="button" disabled={pending} onClick={save} className="rounded-lg bg-sea-500 px-4 py-2 font-semibold text-white disabled:opacity-60">
          {pending ? "…" : t.queue.save}
        </button>
        {ok && <span className="text-sm font-semibold text-run">✓ {t.queue.saved}</span>}
      </div>
      <FormError message={err} />
    </div>
  );
}
