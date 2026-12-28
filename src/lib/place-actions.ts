"use server";

import { updateTag } from "next/cache";
import { allRows } from "./all-rows";
import { getCurrentUser } from "./auth";
import { UUID_RE } from "./photo-shared";
import { createSessionClient } from "./supabase/server";

export type PlaceUndo = { place: string; ids: string[] }[];

async function admin() {
  const user = await getCurrentUser();
  return Boolean(user && user.profile.role === "admin" && user.aal === "aal2");
}

/** Сменя мястото на тези снимки; на части, защото адресът на заявката има таван */
async function setPlace(db: Awaited<ReturnType<typeof createSessionClient>>, ids: string[], place: string) {
  let n = 0;
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await db.from("photos").update({ place }).in("id", ids.slice(i, i + 100)).select("id");
    if (error) return { n, error };
    n += data?.length ?? 0;
  }
  return { n, error: null };
}
const refresh = (ids: string[]) => {
  updateTag("photos");
  for (const id of ids) updateTag(`photo:${id}`);
};

/** Обединява няколко изписвания на едно място във всички снимки. Връща старото, за да може да се отмени. */
export async function mergePlacesAction(from: string[], to: string): Promise<{ ok: true; changed: number; undo: PlaceUndo } | { error: string }> {
  if (!(await admin())) return { error: "not_admin" };
  const target = String(to ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const list = new Set((Array.isArray(from) ? from : []).slice(0, 100).map(String).filter((x) => x && x !== target));
  if (target.length < 2 || !list.size) return { error: "empty" };
  const db = await createSessionClient();
  // сравнява се тук, а не в заявката: в старите места има кавички и запетаи
  const rows = (await allRows<{ id: string; place: string }>((a, b) => db.from("photos").select("id,place").order("id").range(a, b))).filter((r) => list.has(r.place));
  const by = new Map<string, string[]>();
  for (const r of rows) by.set(r.place, [...(by.get(r.place) ?? []), r.id]);
  const ids = rows.map((r) => r.id);
  const { n, error } = await setPlace(db, ids, target);
  refresh(ids);
  if (error) return { error: "generic" };
  return { ok: true, changed: n, undo: [...by].map(([place, x]) => ({ place, ids: x })) };
}

/** Връща последното обединяване */
export async function undoPlacesAction(undo: PlaceUndo): Promise<{ ok: true; changed: number } | { error: string }> {
  if (!(await admin())) return { error: "not_admin" };
  const db = await createSessionClient();
  let changed = 0;
  for (const u of (Array.isArray(undo) ? undo : []).slice(0, 100)) {
    const place = String(u?.place ?? "").trim().slice(0, 80);
    const ids = (Array.isArray(u?.ids) ? u.ids : []).filter((x) => typeof x === "string" && UUID_RE.test(x)).slice(0, 5000);
    if (place.length < 2 || !ids.length) continue;
    const r = await setPlace(db, ids, place);
    changed += r.n;
    refresh(ids);
    if (r.error) return { error: "generic" };
  }
  return { ok: true, changed };
}
