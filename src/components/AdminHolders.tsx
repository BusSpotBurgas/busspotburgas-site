"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { adminApproveUserAction, adminDeleteUserAction, adminRemoveHolderAction, adminSetHolderAction, adminSetUploadBanAction } from "@/lib/holder-admin-actions";

type Role = "owner" | "partner";
type T = {
  title: string; lead: string; owner: string; partner: string; remove: string; confirmRemove: string;
  add: string; pick: string; find: string; saved: string; error: string;
};

/** Панел само за админа: смяна на ролята, махане и добавяне на титуляри (може няколко собственика). */
export function AdminHolders({
  fleet,
  holders,
  users,
  t,
  onSaved,
}: {
  onSaved?: () => void;
  fleet: string;
  holders: { user_id: string; name: string; role: Role }[];
  users: { id: string; name: string }[];
  t: T;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string>();
  const [q, setQ] = useState("");
  const [who, setWho] = useState("");
  const [role, setRole] = useState<Role>("owner");
  const taken = useMemo(() => new Set(holders.map((h) => h.user_id)), [holders]);
  const shown = users.filter((u) => !taken.has(u.id) && (u.id === who || u.name.toLowerCase().includes(q.trim().toLowerCase())));

  const run = (fn: () => Promise<{ ok: true } | { error: string }>) =>
    start(async () => {
      const r = await fn();
      setMsg("ok" in r ? t.saved : t.error);
      if ("ok" in r) (onSaved ?? router.refresh)();
    });

  return (
    <div className="mt-4 space-y-3 rounded-xl border border-dashed border-sea-300 bg-sea-50/50 p-3">
      <p className="text-sm font-bold">🛡 {t.title}</p>
      <p className="text-xs text-muted">{t.lead}</p>
      {holders.length > 0 && (
        <ul className="space-y-2">
          {holders.map((h) => (
            <li key={h.user_id} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="min-w-0 flex-1 truncate font-semibold">{h.name}</span>
              <select
                value={h.role}
                disabled={pending}
                onChange={(e) => run(() => adminSetHolderAction(fleet, h.user_id, e.target.value as Role))}
                className="rounded-lg border border-line bg-surface px-2 py-1 text-xs"
              >
                <option value="owner">{t.owner}</option>
                <option value="partner">{t.partner}</option>
              </select>
              <button
                type="button"
                disabled={pending}
                onClick={() => confirm(t.confirmRemove.replace("{name}", h.name)) && run(() => adminRemoveHolderAction(fleet, h.user_id))}
                className="text-xs font-semibold text-scrapped hover:underline"
              >
                {t.remove}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto]">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.find} className="min-w-0 rounded-lg border border-line bg-surface px-2 py-1.5 text-sm" />
        <select value={who} onChange={(e) => setWho(e.target.value)} className="min-w-0 rounded-lg border border-line bg-surface px-2 py-1.5 text-sm">
          <option value="">{t.pick}</option>
          {shown.map((u) => (
            <option key={u.id} value={u.id}>{u.name}</option>
          ))}
        </select>
        <select value={role} onChange={(e) => setRole(e.target.value as Role)} className="rounded-lg border border-line bg-surface px-2 py-1.5 text-sm">
          <option value="owner">{t.owner}</option>
          <option value="partner">{t.partner}</option>
        </select>
        <button
          type="button"
          disabled={!who || pending}
          onClick={() =>
            run(async () => {
              const r = await adminSetHolderAction(fleet, who, role);
              if ("ok" in r) setWho("");
              return r;
            })
          }
          className="rounded-lg bg-sea-500 px-3 py-1.5 text-sm font-semibold text-white hover:bg-sea-600 disabled:opacity-40"
        >
          + {t.add}
        </button>
      </div>
      {msg && <p className="text-xs">{msg}</p>}
    </div>
  );
}

/** Бутон „Одобри“ / „Махни одобрението“ за профил (в „Регистрирани“). */
export function ApproveUser({ userId, approved, t }: { userId: string; approved: boolean; t: { approve: string; unapprove: string; confirmUnapprove: string; error: string } }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState(false);
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          (approved ? confirm(t.confirmUnapprove) : true) &&
          start(async () => {
            const r = await adminApproveUserAction(userId, !approved);
            setErr(!("ok" in r));
            if ("ok" in r) router.refresh();
          })
        }
        className={approved ? "text-xs font-semibold text-muted hover:text-scrapped hover:underline" : "rounded-lg bg-run px-3 py-1.5 text-xs font-bold text-white disabled:opacity-60"}
      >
        {pending ? "…" : approved ? t.unapprove : `✓ ${t.approve}`}
      </button>
      {err && <span className="text-xs text-scrapped">{t.error}</span>}
    </span>
  );
}

/** „Изтрий профила“ – само за админа, с двойно потвърждение. */
export function DeleteUser({ userId, name, t }: { userId: string; name: string; t: { del: string; confirm1: string; confirm2: string; error: string } }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState(false);
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          confirm(t.confirm1.replace("{name}", name)) &&
          prompt(t.confirm2.replace("{name}", name))?.trim() === name &&
          start(async () => {
            const r = await adminDeleteUserAction(userId);
            setErr(!("ok" in r));
            if ("ok" in r) router.refresh();
          })
        }
        className="text-xs font-semibold text-scrapped hover:underline disabled:opacity-60"
      >
        {pending ? "…" : `🗑 ${t.del}`}
      </button>
      {err && <span className="text-xs text-scrapped">{t.error}</span>}
    </span>
  );
}

/** Спиране/пускане на качването на снимки за спотър (само за админа). */
export function UploadBan({
  userId,
  name,
  until,
  lang,
  t,
}: {
  userId: string;
  name: string;
  until: string | null;
  lang: string;
  t: { ban: string; banDay: string; banWeek: string; banForever: string; banLift: string; bannedUntil: string; bannedForever: string; banConfirm: string; error: string };
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState(false);
  // сървърът подава само активните спирания
  const active = until !== null;
  const set = (days: 1 | 7 | 0 | null) =>
    (days === null || confirm(t.banConfirm.replace("{name}", name))) &&
    start(async () => {
      const r = await adminSetUploadBanAction(userId, days);
      setErr(!("ok" in r));
      if ("ok" in r) router.refresh();
    });
  const btn = "rounded-lg border border-line px-2 py-1 text-xs font-semibold hover:border-scrapped/50 disabled:opacity-60";
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className="text-xs text-muted">{t.ban}:</span>
      {active ? (
        <>
          <span className="text-xs font-semibold text-scrapped">
            {until === "infinity"
              ? t.bannedForever
              : t.bannedUntil.replace("{date}", new Date(until!).toLocaleString(lang === "bg" ? "bg-BG" : "en-GB", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Sofia" }))}
          </span>
          <button type="button" disabled={pending} onClick={() => set(null)} className={btn}>
            {t.banLift}
          </button>
        </>
      ) : (
        <>
          <button type="button" disabled={pending} onClick={() => set(1)} className={btn}>{t.banDay}</button>
          <button type="button" disabled={pending} onClick={() => set(7)} className={btn}>{t.banWeek}</button>
          <button type="button" disabled={pending} onClick={() => set(0)} className={btn}>{t.banForever}</button>
        </>
      )}
      {err && <span className="text-xs text-scrapped">{t.error}</span>}
    </span>
  );
}
