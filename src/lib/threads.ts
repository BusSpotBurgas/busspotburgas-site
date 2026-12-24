import "server-only";

import { allRows } from "./all-rows";
import { createSessionClient } from "./supabase/server";

export type ThreadMessage = { id: number; from_admin: boolean; body: string; created_at: string; read_by_user_at: string | null; read_by_admin_at: string | null };
export type ThreadSummary = { user_id: string; name: string; avatar: string | null; last: ThreadMessage; unread: number; count: number };

const COLS = "id,from_admin,body,created_at,read_by_user_at,read_by_admin_at";

/** Разговорът на един спотър с админа (спотърът вижда своя; админът – всеки). */
export async function getThread(userId: string): Promise<ThreadMessage[]> {
  const db = await createSessionClient();
  const { data } = await db.from("admin_messages").select(COLS).eq("user_id", userId).order("created_at").limit(500);
  return (data ?? []) as ThreadMessage[];
}

/** Всички разговори (за админа): последното съобщение и колко непрочетени отговора има. */
export async function getThreads(): Promise<ThreadSummary[]> {
  const db = await createSessionClient();
  const rows = await allRows<ThreadMessage & { user_id: string; profiles: { display_name: string | null; avatar_url: string | null } | null }>((a, b) =>
    db.from("admin_messages").select(`user_id,${COLS},profiles:user_id(display_name,avatar_url)`).order("created_at", { ascending: false }).order("id").range(a, b)
  );
  const by = new Map<string, ThreadSummary>();
  for (const r of rows) {
    const t = by.get(r.user_id) ?? { user_id: r.user_id, name: r.profiles?.display_name ?? "—", avatar: r.profiles?.avatar_url ?? null, last: r, unread: 0, count: 0 };
    t.count++;
    if (!r.from_admin && !r.read_by_admin_at) t.unread++;
    by.set(r.user_id, t);
  }
  return [...by.values()].sort((a, b) => b.unread - a.unread || b.last.created_at.localeCompare(a.last.created_at));
}
