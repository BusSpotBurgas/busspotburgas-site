"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteIdeaAction, setIdeaStatusAction, submitIdeaAction, type IdeaStatus } from "@/lib/ideas-actions";

export type Idea = { id: number; text: string; status: IdeaStatus; admin_note: string | null; created_at: string; author?: string | null };
type StatusT = Record<IdeaStatus, string>;

const COLORS: Record<IdeaStatus, string> = {
  new: "bg-sand text-ink",
  planned: "bg-sea-100 text-sea-600",
  done: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red-100 text-red-800",
};

export function StatusPill({ s, t }: { s: IdeaStatus; t: StatusT }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${COLORS[s]}`}>{t[s]}</span>;
}

/** Формата за нова идея (за влезлите спотъри). */
export function IdeaForm({ t }: { t: { placeholder: string; send: string; sent: string; short: string; rateLimit: string; error: string } }) {
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<string>();
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="space-y-3 rounded-card border border-line bg-surface p-4 shadow-card">
      <textarea
        value={text}
        maxLength={500}
        rows={4}
        placeholder={t.placeholder}
        onChange={(e) => setText(e.target.value)}
        className="w-full rounded-lg border border-line bg-canvas px-3 py-2"
      />
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={text.trim().length < 5 || pending}
          onClick={() =>
            start(async () => {
              const r = await submitIdeaAction(text);
              if ("error" in r) setMsg(r.error === "short" ? t.short : r.error === "rate_limit" ? t.rateLimit : t.error);
              else {
                setMsg(t.sent);
                setText("");
                router.refresh();
              }
            })
          }
          className="rounded-lg bg-sea-500 px-4 py-2 font-semibold text-white hover:bg-sea-600 disabled:opacity-40"
        >
          💡 {pending ? "…" : t.send}
        </button>
        <span className="text-xs text-muted">{text.length}/500</span>
        {msg && <span className="text-sm">{msg}</span>}
      </div>
    </div>
  );
}

/** Една идея в админ списъка: статус, отговор, изтриване. */
export function AdminIdea({ idea, lang, t }: { idea: Idea; lang: string; t: { status: StatusT; note: string; save: string; saved: string; del: string; confirmDel: string; error: string; anon: string } }) {
  const [status, setStatus] = useState<IdeaStatus>(idea.status);
  const [note, setNote] = useState(idea.admin_note ?? "");
  const [msg, setMsg] = useState<string>();
  const [gone, setGone] = useState(false);
  const [pending, start] = useTransition();
  if (gone) return null;
  return (
    <li className="space-y-3 rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <StatusPill s={idea.status} t={t.status} />
        <span className="font-semibold text-ink">{idea.author ?? t.anon}</span>
        <span>· {new Date(idea.created_at).toLocaleString(lang === "bg" ? "bg-BG" : "en-GB", { timeZone: "Europe/Sofia" })}</span>
      </div>
      <p className="whitespace-pre-wrap break-words">{idea.text}</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[auto_minmax(0,1fr)]">
        <select value={status} onChange={(e) => setStatus(e.target.value as IdeaStatus)} className="rounded-lg border border-line bg-canvas px-3 py-2">
          {(Object.keys(t.status) as IdeaStatus[]).map((s) => (
            <option key={s} value={s}>{t.status[s]}</option>
          ))}
        </select>
        <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder={t.note} className="min-w-0 rounded-lg border border-line bg-canvas px-3 py-2" />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await setIdeaStatusAction(idea.id, status, note);
              setMsg("error" in r ? t.error : t.saved);
            })
          }
          className="rounded-lg bg-sea-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sea-600 disabled:opacity-40"
        >
          {pending ? "…" : t.save}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            confirm(t.confirmDel) &&
            start(async () => {
              const r = await deleteIdeaAction(idea.id);
              if ("error" in r) setMsg(t.error);
              else setGone(true);
            })
          }
          className="text-sm font-semibold text-red-600 hover:underline"
        >
          {t.del}
        </button>
        {msg && <span className="text-sm">{msg}</span>}
      </div>
    </li>
  );
}
