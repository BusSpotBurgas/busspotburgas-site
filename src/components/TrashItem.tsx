"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { purgePhotoAction, restorePhotoAction } from "@/lib/photo-actions";

/** Върни / изтрий завинаги. */
export function TrashButtons({ id }: { id: string }) {
  const router = useRouter();
  const [err, setErr] = useState(false);
  const [pending, start] = useTransition();
  const go = (fn: (id: string) => Promise<{ ok?: boolean }>) =>
    start(async () => {
      const r = await fn(id).catch(() => ({ ok: false }));
      setErr(!r.ok);
      if (r.ok) router.refresh();
    });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" disabled={pending} onClick={() => go(restorePhotoAction)} className="min-h-11 rounded-xl bg-run px-5 text-sm font-semibold text-white disabled:opacity-60">↩ Върни снимката</button>
      <button type="button" disabled={pending} onClick={() => confirm("Да изтрия ли снимката завинаги? След това не може да се върне.") && go(purgePhotoAction)} className="min-h-11 rounded-xl px-3 text-sm font-semibold text-scrapped disabled:opacity-60">Изтрий завинаги</button>
      {err && <p role="alert" className="text-sm text-scrapped">Не стана. Опитай пак.</p>}
    </div>
  );
}
