"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Dictionary } from "@/lib/i18n";
import { adminDeletePhotoAction } from "@/lib/photo-actions";
import { REJECT_REASONS, type RejectReason } from "@/lib/photo-shared";
import { FormError } from "./ui";

const field = "w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-sea-400";

/** Админът изтрива снимка (и публикувана) – с причина; авторът получава известие и имейл. */
export function AdminDeletePhoto({ id, back, reasons, error }: { id: string; back: string; reasons: Dictionary["reasons"]; error: string }) {
  const router = useRouter();
  const [reason, setReason] = useState<RejectReason>("other");
  const [note, setNote] = useState("");
  const [err, setErr] = useState<string>();
  const [pending, start] = useTransition();

  return (
    <div className="space-y-2 text-sm">
      <p className="text-xs text-muted">Снимката отива в кошчето за 30 дни и може да се върне. Авторът получава известие в сайта и имейл с причината.</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[auto_1fr]">
        <select value={reason} onChange={(e) => setReason(e.target.value as RejectReason)} className={field} aria-label="Причина">
          {REJECT_REASONS.map((r) => (
            <option key={r} value={r}>{reasons[r]}</option>
          ))}
        </select>
        <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Бележка към автора (по желание)" className={field} />
      </div>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!confirm(`Да преместя ли снимката в кошчето?\nПричина: ${reasons[reason]}${note ? ` – ${note}` : ""}\nАвторът ще получи известие и имейл.`)) return;
          setErr(undefined);
          start(async () => {
            const r = await adminDeletePhotoAction(id, reason, note).catch(() => ({ error: "generic" }) as { ok?: boolean; error?: string });
            if (r.ok) router.push(back);
            else setErr(error);
          });
        }}
        className="rounded-lg bg-scrapped px-4 py-2 font-semibold text-white disabled:opacity-60"
      >
        {pending ? "…" : "🗑 Изтрий снимката"}
      </button>
      <FormError message={err} />
    </div>
  );
}
