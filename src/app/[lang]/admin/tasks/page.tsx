import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { NewTask, TaskCard, type Admin, type Task, type TaskUpdate } from "@/components/AdminTasks";
import { requireUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { createSessionClient } from "@/lib/supabase/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminTasksPage({ params }: PageProps<"/[lang]/admin/tasks">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-3xl animate-pulse px-4 py-8" />}>
      <Tasks lang={lang} />
    </Suspense>
  );
}

type Row = Omit<Task, "assignee" | "creator" | "updates"> & { created_by: string | null };
type URow = Omit<TaskUpdate, "author"> & { task_id: number; author_id: string | null };

async function Tasks({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/admin/tasks`);
  const t = await getDictionary(lang);
  if (user.profile.role !== "admin" || user.aal !== "aal2") {
    return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  }
  const bg = lang !== "en";
  const db = await createSessionClient();
  const [{ data: adminRows }, { data: taskRows }, { data: updRows }] = await Promise.all([
    db.from("profiles").select("id,display_name").eq("role", "admin").order("display_name"),
    db.from("admin_tasks").select("id,title,body,assignee_id,created_by,status,progress,due_date,created_at,updated_at").order("updated_at", { ascending: false }).limit(300),
    db.from("admin_task_updates").select("id,task_id,author_id,body,status,progress,created_at").order("created_at", { ascending: true }).limit(3000),
  ]);
  const admins: Admin[] = (adminRows ?? []).map((a) => ({ id: a.id as string, name: (a.display_name as string | null) ?? "admin" }));
  const name = (id: string | null) => admins.find((a) => a.id === id)?.name ?? "—";
  const updates = new Map<number, TaskUpdate[]>();
  for (const u of (updRows ?? []) as URow[]) {
    const list = updates.get(u.task_id) ?? [];
    list.push({ id: u.id, author: name(u.author_id), body: u.body, status: u.status, progress: u.progress, created_at: u.created_at });
    updates.set(u.task_id, list);
  }
  const tasks: Task[] = ((taskRows ?? []) as Row[]).map((r) => ({ ...r, assignee: name(r.assignee_id), creator: name(r.created_by), updates: updates.get(r.id) ?? [] }));
  const order = (x: Task) => (x.status === "doing" ? 0 : 1);
  const open = tasks.filter((x) => x.status !== "done").sort((a, b) => order(a) - order(b));
  const mine = open.filter((x) => x.assignee_id === user.id);
  const others = open.filter((x) => x.assignee_id !== user.id);
  const done = tasks.filter((x) => x.status === "done").slice(0, 30);
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Sofia" });

  const section = (title: string, list: Task[], emptyText: string) => (
    <section className="space-y-3">
      <h2 className="font-display text-xl font-bold">
        {title} <span className="text-muted">({list.length})</span>
      </h2>
      {list.length === 0 ? (
        <p className="rounded-card border border-line bg-surface p-5 text-center text-sm text-muted">{emptyText}</p>
      ) : (
        <ul className="space-y-3">
          {list.map((x) => (
            <TaskCard key={`${x.id}-${x.updated_at}`} task={x} admins={admins} me={user.id} lang={lang} today={today} />
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-sea-600 hover:underline">
        ← {t.admin.title}
      </Link>
      <h1 className="font-display text-3xl font-extrabold">🗂 {bg ? "Задачи на админите" : "Admin tasks"}</h1>
      <p className="text-muted">
        {bg
          ? "Дай задача на другия админ (или на себе си). Който я прави, пише докъде е стигнал и я отбелязва като готова – другият получава известие."
          : "Give a task to another admin (or yourself). Whoever does it writes how far they got and marks it done – the other admin gets a notification."}
      </p>
      <NewTask admins={admins} me={user.id} lang={lang} />
      {section(bg ? "🙋 За мен" : "🙋 For me", mine, bg ? "Нямаш отворени задачи. 🎉" : "No open tasks for you. 🎉")}
      {section(bg ? "👥 За другите" : "👥 For others", others, bg ? "Няма отворени задачи за другите." : "No open tasks for others.")}
      {done.length > 0 && (
        <details>
          <summary className="cursor-pointer font-display text-xl font-bold">
            ✅ {bg ? "Готови" : "Done"} <span className="text-muted">({done.length})</span>
          </summary>
          <ul className="mt-3 space-y-3">
            {done.map((x) => (
              <TaskCard key={`${x.id}-${x.updated_at}`} task={x} admins={admins} me={user.id} lang={lang} today={today} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
