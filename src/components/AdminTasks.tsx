"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addTaskUpdateAction, createTaskAction, deleteTaskAction, reassignTaskAction, type TaskStatus } from "@/lib/task-actions";

export type Admin = { id: string; name: string };
export type TaskUpdate = { id: number; author: string; body: string; status: TaskStatus | null; progress: number | null; created_at: string };
export type Task = {
  id: number;
  title: string;
  body: string | null;
  assignee_id: string;
  assignee: string;
  creator: string;
  status: TaskStatus;
  progress: number;
  due_date: string | null;
  created_at: string;
  updated_at: string;
  updates: TaskUpdate[];
};

const TXT = {
  bg: {
    newTask: "➕ Нова задача",
    title: "Какво трябва да се направи",
    body: "Подробности (по желание)",
    to: "За кого",
    me: "(аз)",
    due: "Срок (по желание)",
    give: "Дай задачата",
    status: { todo: "📋 За правене", doing: "🔧 В процес", done: "✅ Готово" } as Record<TaskStatus, string>,
    from: "от",
    for: "за",
    dueShort: "срок",
    late: "просрочена",
    progress: "Докъде си",
    note: "Какво направи / докъде стигна…",
    save: "Запиши",
    reassign: "Прехвърли на",
    del: "Изтрий",
    confirmDel: "Да изтрия ли задачата завинаги?",
    history: "История",
    noUpdates: "Още няма бележки.",
    error: "Нещо се обърка. Опитай пак.",
    empty: "Напиши бележка или смени състоянието.",
    short: "Напиши какво трябва да се направи.",
  },
  en: {
    newTask: "➕ New task",
    title: "What needs to be done",
    body: "Details (optional)",
    to: "For",
    me: "(me)",
    due: "Due date (optional)",
    give: "Assign task",
    status: { todo: "📋 To do", doing: "🔧 In progress", done: "✅ Done" } as Record<TaskStatus, string>,
    from: "from",
    for: "for",
    dueShort: "due",
    late: "overdue",
    progress: "Progress",
    note: "What you did / how far you got…",
    save: "Save",
    reassign: "Reassign to",
    del: "Delete",
    confirmDel: "Delete this task forever?",
    history: "History",
    noUpdates: "No notes yet.",
    error: "Something went wrong. Try again.",
    empty: "Write a note or change the status.",
    short: "Write what needs to be done.",
  },
};
const tx = (lang: string) => (lang === "en" ? TXT.en : TXT.bg);
const when = (iso: string, lang: string) =>
  new Date(iso).toLocaleString(lang === "en" ? "en-GB" : "bg-BG", { timeZone: "Europe/Sofia", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const input = "w-full min-w-0 rounded-lg border border-line bg-canvas px-3 py-2";
const btn = "rounded-lg bg-sea-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sea-600 disabled:opacity-40";

export function NewTask({ admins, me, lang }: { admins: Admin[]; me: string; lang: string }) {
  const t = tx(lang);
  const router = useRouter();
  const other = admins.find((a) => a.id !== me)?.id ?? me;
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [assignee, setAssignee] = useState(other);
  const [due, setDue] = useState("");
  const [msg, setMsg] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <details className="rounded-card border border-line bg-surface p-4 shadow-card" open>
      <summary className="cursor-pointer font-display text-lg font-bold">{t.newTask}</summary>
      <form
        className="mt-3 space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await createTaskAction({ title, body, assignee, due });
            if ("error" in r) return setMsg(r.error === "short" ? t.short : t.error);
            setTitle("");
            setBody("");
            setDue("");
            setMsg(undefined);
            router.refresh();
          });
        }}
      >
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} placeholder={t.title} className={input} required />
        <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} rows={3} placeholder={t.body} className={input} />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block text-muted">{t.to}</span>
            <select value={assignee} onChange={(e) => setAssignee(e.target.value)} className={input}>
              {admins.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} {a.id === me ? t.me : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-muted">{t.due}</span>
            <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={input} />
          </label>
        </div>
        <div className="flex items-center gap-3">
          <button type="submit" disabled={pending} className={btn}>
            {pending ? "…" : t.give}
          </button>
          {msg && <span className="text-sm text-red-600">{msg}</span>}
        </div>
      </form>
    </details>
  );
}

export function TaskCard({ task, admins, me, lang, today }: { task: Task; admins: Admin[]; me: string; lang: string; today: string }) {
  const t = tx(lang);
  const router = useRouter();
  const [status, setStatus] = useState<TaskStatus>(task.status);
  const [progress, setProgress] = useState(task.progress);
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<string>();
  const [pending, start] = useTransition();
  const late = task.status !== "done" && task.due_date && task.due_date < today;
  const mine = task.assignee_id === me;
  const color = task.status === "done" ? "bg-green-500" : task.status === "doing" ? "bg-sea-500" : "bg-line";
  return (
    <li className={`space-y-3 rounded-card border bg-surface p-4 shadow-card ${mine && task.status !== "done" ? "border-sea-300" : "border-line"}`}>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <span className="rounded-full bg-canvas px-2 py-0.5 font-semibold text-ink">{t.status[task.status]}</span>
        <span>
          {t.for} <b className="text-ink">{task.assignee}</b> · {t.from} {task.creator} · {when(task.created_at, lang)}
        </span>
        {task.due_date && (
          <span className={late ? "font-semibold text-red-600" : ""}>
            · {t.dueShort} {task.due_date.split("-").reverse().join(".")} {late ? `(${t.late})` : ""}
          </span>
        )}
      </div>
      <h3 className="font-display text-lg font-bold break-words">{task.title}</h3>
      {task.body && <p className="whitespace-pre-wrap break-words text-sm">{task.body}</p>}
      <div className="flex items-center gap-2">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-canvas">
          <div className={`h-full ${color}`} style={{ width: `${task.status === "done" ? 100 : task.progress}%` }} />
        </div>
        <span className="w-10 text-right text-xs font-semibold">{task.status === "done" ? 100 : task.progress}%</span>
      </div>

      <details>
        <summary className="cursor-pointer text-sm font-semibold text-sea-600">
          {t.history} ({task.updates.length})
        </summary>
        {task.updates.length === 0 ? (
          <p className="mt-2 text-sm text-muted">{t.noUpdates}</p>
        ) : (
          <ul className="mt-2 space-y-2 border-l-2 border-line pl-3">
            {task.updates.map((u) => (
              <li key={u.id} className="text-sm">
                <div className="text-xs text-muted">
                  <b className="text-ink">{u.author}</b> · {when(u.created_at, lang)}
                  {u.status && <> · {t.status[u.status]}</>}
                  {u.progress !== null && <> · {u.progress}%</>}
                </div>
                {u.body && <p className="whitespace-pre-wrap break-words">{u.body}</p>}
              </li>
            ))}
          </ul>
        )}
      </details>

      <div className="space-y-2 rounded-lg bg-canvas p-3">
        <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} rows={2} placeholder={t.note} className={`${input} bg-surface`} />
        <div className="flex flex-wrap items-center gap-2">
          <select value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)} className="rounded-lg border border-line bg-surface px-3 py-2 text-sm">
            {(Object.keys(t.status) as TaskStatus[]).map((s) => (
              <option key={s} value={s}>
                {t.status[s]}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted">{t.progress}</span>
            <input type="range" min={0} max={100} step={10} value={status === "done" ? 100 : progress} disabled={status === "done"} onChange={(e) => setProgress(Number(e.target.value))} />
            <span className="w-10 font-semibold">{status === "done" ? 100 : progress}%</span>
          </label>
          <button
            type="button"
            disabled={pending}
            className={btn}
            onClick={() =>
              start(async () => {
                const r = await addTaskUpdateAction(task.id, { body: note, status, progress: status === "done" ? 100 : progress });
                if ("error" in r) return setMsg(r.error === "empty" ? t.empty : t.error);
                setNote("");
                setMsg(undefined);
                router.refresh();
              })
            }
          >
            {pending ? "…" : t.save}
          </button>
        </div>
        {msg && <p className="text-sm text-red-600">{msg}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        {admins.length > 1 && (
          <label className="flex items-center gap-2">
            <span className="text-muted">{t.reassign}</span>
            <select
              value={task.assignee_id}
              disabled={pending}
              onChange={(e) =>
                start(async () => {
                  const r = await reassignTaskAction(task.id, e.target.value);
                  if ("error" in r) setMsg(t.error);
                  else router.refresh();
                })
              }
              className="rounded-lg border border-line bg-canvas px-2 py-1"
            >
              {admins.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            confirm(t.confirmDel) &&
            start(async () => {
              const r = await deleteTaskAction(task.id);
              if ("error" in r) setMsg(t.error);
              else router.refresh();
            })
          }
          className="font-semibold text-red-600 hover:underline"
        >
          {t.del}
        </button>
      </div>
    </li>
  );
}
