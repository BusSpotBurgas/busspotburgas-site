"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createRoleAction, deleteRoleAction, setDefaultRoleAction, setUserRoleAction, updateRoleAction } from "@/lib/roles-actions";
import { PERMS } from "@/lib/perms";

export type RoleRow = { id: number; name: string; perms: string[]; is_default: boolean; users: number };
type T = Record<string, string>;

function PermBoxes({ value, onChange, labels }: { value: string[]; onChange: (v: string[]) => void; labels: T }) {
  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2">
      {PERMS.map((p) => (
        <label key={p} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-sea-500"
            checked={value.includes(p)}
            onChange={(e) => onChange(e.target.checked ? [...value, p] : value.filter((x) => x !== p))}
          />
          {labels[p]}
        </label>
      ))}
    </div>
  );
}

function RoleCard({ role, t, perms, errors }: { role: RoleRow; t: T; perms: T; errors: T }) {
  const router = useRouter();
  const [name, setName] = useState(role.name);
  const [p, setP] = useState<string[]>(role.perms);
  const [msg, setMsg] = useState<string>();
  const [pending, start] = useTransition();
  const dirty = name !== role.name || [...p].sort().join() !== [...role.perms].sort().join();
  const run = (fn: () => Promise<{ ok: true } | { error: string }>, okMsg?: string) =>
    start(async () => {
      const r = await fn();
      if ("error" in r) setMsg(r.error === "exists" ? errors.exists : errors.generic);
      else {
        setMsg(okMsg);
        router.refresh();
      }
    });

  return (
    <li className="space-y-3 rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="flex flex-wrap items-center gap-2">
        <input
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          aria-label={t.name}
          className="min-w-0 flex-1 rounded-lg border border-line bg-canvas px-3 py-2 font-semibold"
        />
        {role.is_default && <span className="rounded-full bg-sea-500 px-2.5 py-1 text-xs font-bold text-white">{t.isDefault}</span>}
        <span className="text-xs text-muted">
          {role.users} {t.users}
        </span>
      </div>
      <PermBoxes value={p} onChange={setP} labels={perms} />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={!dirty || pending}
          onClick={() => run(() => updateRoleAction(role.id, name, p), t.saved)}
          className="rounded-lg bg-sea-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sea-600 disabled:opacity-40"
        >
          {t.save}
        </button>
        {!role.is_default && (
          <>
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => setDefaultRoleAction(role.id))}
              className="rounded-lg border border-line px-3 py-2 text-sm font-semibold hover:border-sea-300"
            >
              {t.makeDefault}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => confirm(t.confirmDel) && run(() => deleteRoleAction(role.id))}
              className="ml-auto rounded-lg px-3 py-2 text-sm font-semibold text-scrapped hover:bg-scrapped/10"
            >
              {t.del}
            </button>
          </>
        )}
        {msg && <span className="text-sm text-muted">{msg}</span>}
      </div>
      {role.is_default && <p className="text-xs text-muted">{t.defaultNote}</p>}
    </li>
  );
}

export function AdminRoles({ roles, t, perms, errors }: { roles: RoleRow[]; t: T; perms: T; errors: T }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [p, setP] = useState<string[]>([]);
  const [err, setErr] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <div className="space-y-5">
      <ul className="space-y-3">
        {roles.map((r) => (
          <RoleCard key={`${r.id}-${r.name}-${r.perms.join()}-${r.is_default}`} role={r} t={t} perms={perms} errors={errors} />
        ))}
      </ul>
      <section className="space-y-3 rounded-card border border-dashed border-sea-500/40 bg-sea-50/40 p-4">
        <h2 className="font-display text-lg font-bold">＋ {t.add}</h2>
        <input
          value={name}
          maxLength={40}
          placeholder={t.name}
          onChange={(e) => setName(e.target.value)}
          className="w-full rounded-lg border border-line bg-surface px-3 py-2"
        />
        <PermBoxes value={p} onChange={setP} labels={perms} />
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={!name.trim() || pending}
            onClick={() =>
              start(async () => {
                const r = await createRoleAction(name, p);
                if ("error" in r) setErr(r.error === "exists" ? errors.exists : errors.generic);
                else {
                  setName("");
                  setP([]);
                  setErr(undefined);
                  router.refresh();
                }
              })
            }
            className="rounded-lg bg-sea-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sea-600 disabled:opacity-40"
          >
            {t.create}
          </button>
          {err && <span className="text-sm text-scrapped">{err}</span>}
        </div>
      </section>
    </div>
  );
}

/** Падащо меню за ролята на един спотър (страницата „Регистрирани“). */
export function RoleSelect({ userId, value, roles, label }: { userId: string; value: number | null; roles: { id: number; name: string }[]; label: string }) {
  const router = useRouter();
  const [v, setV] = useState(value ?? "");
  const [state, setState] = useState<"idle" | "ok" | "err">("idle");
  const [pending, start] = useTransition();
  return (
    <label className="flex items-center gap-2 text-xs">
      <span className="text-muted">{label}</span>
      <select
        value={v}
        disabled={pending}
        onChange={(e) => {
          const next = Number(e.target.value);
          const prev = v;
          setV(next); // веднага
          start(async () => {
            const r = await setUserRoleAction(userId, next);
            if ("error" in r) {
              setV(prev);
              setState("err");
            } else {
              setState("ok");
              router.refresh();
            }
          });
        }}
        className="rounded-lg border border-line bg-canvas px-2 py-1 text-sm"
      >
        {roles.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
      {state === "ok" && <span className="text-sea-600">✓</span>}
      {state === "err" && <span className="text-scrapped">✗</span>}
    </label>
  );
}
