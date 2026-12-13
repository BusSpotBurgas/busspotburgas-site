"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "./auth";
import { notifyUsers } from "./notify";
import { createSessionClient } from "./supabase/server";

export type TaskStatus = "todo" | "doing" | "done";
const STATUSES: TaskStatus[] = ["todo", "doing", "done"];
const clean = (s: unknown, max: number) => String(s ?? "").trim().slice(0, max);
type R = { ok: true; id?: number } | { error: string };

async function admin() {
  const user = await getCurrentUser();
  return user && user.profile.role === "admin" && user.aal === "aal2" ? user : null;
}

/** Нова задача: за друг админ или за себе си. Изпълнителят получава известие. */
export async function createTaskAction(input: { title: string; body: string; assignee: string; due: string }): Promise<R> {
  const user = await admin();
  if (!user) return { error: "not_admin" };
  const title = clean(input.title, 140).replace(/\s+/g, " ");
  if (title.length < 2) return { error: "short" };
  const due = /^\d{4}-\d{2}-\d{2}$/.test(input.due) ? input.due : null;
  const db = await createSessionClient();
  const { data, error } = await db
    .from("admin_tasks")
    .insert({ title, body: clean(input.body, 2000) || null, assignee_id: input.assignee, due_date: due })
    .select("id")
    .single();
  if (error || !data) return { error: error?.message.includes("assignee_not_admin") ? "assignee" : "generic" };
  if (input.assignee !== user.id) {
    await notifyUsers([input.assignee], "task_new", { author: user.profile.display_name ?? "admin", text: title.slice(0, 120), ref: String(data.id) });
  }
  revalidatePath("/[lang]/admin/tasks", "page");
  return { ok: true, id: data.id as number };
}

/** Докъде е стигнал: бележка + (по желание) ново състояние и процент. Другият админ получава известие. */
export async function addTaskUpdateAction(id: number, input: { body: string; status: TaskStatus; progress: number }): Promise<R> {
  const user = await admin();
  if (!user) return { error: "not_admin" };
  if (!Number.isInteger(id) || !STATUSES.includes(input.status)) return { error: "bad" };
  const progress = Math.max(0, Math.min(100, Math.round(Number(input.progress) || 0)));
  const body = clean(input.body, 2000);
  const db = await createSessionClient();
  const { data: task } = await db.from("admin_tasks").select("id,title,status,progress,assignee_id,created_by").eq("id", id).single();
  if (!task) return { error: "generic" };
  const changed = task.status !== input.status || task.progress !== progress;
  if (!body && !changed) return { error: "empty" };
  if (changed) {
    const { error } = await db.from("admin_tasks").update({ status: input.status, progress }).eq("id", id);
    if (error) return { error: "generic" };
  }
  const { error } = await db.from("admin_task_updates").insert({
    task_id: id,
    body,
    status: task.status !== input.status ? input.status : null,
    progress: task.progress !== progress ? (input.status === "done" ? 100 : progress) : null,
  });
  if (error) return { error: "generic" };
  const others = [task.assignee_id, task.created_by].filter((x) => x && x !== user.id) as string[];
  await notifyUsers(others, "task_update", {
    author: user.profile.display_name ?? "admin",
    text: String(task.title).slice(0, 80),
    status: input.status,
    count: input.status === "done" ? 100 : progress,
    ref: String(id),
  });
  revalidatePath("/[lang]/admin/tasks", "page");
  return { ok: true };
}

/** Смяна на изпълнителя (прехвърляне на задачата). */
export async function reassignTaskAction(id: number, assignee: string): Promise<R> {
  const user = await admin();
  if (!user) return { error: "not_admin" };
  const db = await createSessionClient();
  const { data, error } = await db.from("admin_tasks").update({ assignee_id: assignee }).eq("id", id).select("title").single();
  if (error || !data) return { error: "generic" };
  if (assignee !== user.id) {
    await notifyUsers([assignee], "task_new", { author: user.profile.display_name ?? "admin", text: String(data.title).slice(0, 120), ref: String(id) });
  }
  revalidatePath("/[lang]/admin/tasks", "page");
  return { ok: true };
}

export async function deleteTaskAction(id: number): Promise<R> {
  const user = await admin();
  if (!user) return { error: "not_admin" };
  const db = await createSessionClient();
  const { error } = await db.from("admin_tasks").delete().eq("id", id);
  if (error) return { error: "generic" };
  revalidatePath("/[lang]/admin/tasks", "page");
  return { ok: true };
}
