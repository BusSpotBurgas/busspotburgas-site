"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Dictionary } from "@/lib/i18n";
import { adminSetBonusesAction } from "@/lib/photo-actions";
import { BONUSES, BONUS_KEYS, type BonusKey } from "@/lib/photo-shared";
import { FormError } from "./ui";

/** Админът дава/маха бонус точки на вече одобрена снимка. */
export function BonusEditor({ id, initial, t, error }: { id: string; initial: string[]; t: Pick<Dictionary, "bonuses" | "bonusUi">; error: string }) {
  const router = useRouter();
  const [keys, setKeys] = useState<BonusKey[]>(initial.filter((k): k is BonusKey => k in BONUSES));
  const [pending, start] = useTransition();
  const [ok, setOk] = useState(false);
  const [err, setErr] = useState<string>();
  return (
    <div className="space-y-2 text-sm">
      <p className="text-xs text-muted">{t.bonusUi.hint}</p>
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {BONUS_KEYS.map((k) => (
          <label key={k} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={keys.includes(k)}
              onChange={(e) => {
                setOk(false);
                setKeys(e.target.checked ? [...keys, k] : keys.filter((x) => x !== k));
              }}
              className="accent-sea-500"
            />
            {BONUSES[k].icon} {t.bonuses[k]} <span className="num text-xs font-semibold text-run">+{BONUSES[k].pts}</span>
          </label>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setErr(undefined);
              const r = await adminSetBonusesAction(id, keys).catch(() => ({ error: "generic" }) as { ok?: boolean; error?: string });
              if (r.ok) {
                setOk(true);
                router.refresh();
              } else setErr(error);
            })
          }
          className="rounded-lg bg-sea-500 px-4 py-2 font-semibold text-white disabled:opacity-60"
        >
          {pending ? "…" : t.bonusUi.save}
        </button>
        {ok && <span className="font-semibold text-run">✓ {t.bonusUi.saved}</span>}
      </div>
      <FormError message={err} />
    </div>
  );
}
