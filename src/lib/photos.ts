import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { allRows } from "./all-rows";
import * as store from "./photo-store";
import { PHOTO_COLS, UUID_RE, adKey, publicPhotoUrl, saysNoAd, sofiaDay, type Appeal, type PhotoRow } from "./photo-shared";
import { lineWarnings, tripWarnings, type LineWarning } from "./photo-map";
import { isOld, oldNote, type OldNote } from "./old-check";
import type { TripWarning } from "./trip-check";
import { vehicleRarity } from "./rarity";
import { hasSupabase } from "./supabase/env";
import { createPublicClient, createSessionClient } from "./supabase/server";

export type VehicleDetails = {
  id: number;
  fleet_number: string;
  model_id: string;
  status: "run" | "new" | "stop" | "service" | "off" | "scrapped";
  reg_number: string | null;
  garage: string | null;
  built_year: number | null;
  in_service_since: string | null;
  old_numbers: string[];
  length_m: number | null;
  doors: number | null;
  seats: number | null;
  fuel: string | null;
};

export type Holder = { user_id: string; role: "owner" | "partner"; display_name: string | null; avatar_url: string | null };

/** Кола + одобрените ѝ снимки + титулярите. */
export async function getVehiclePage(fleetNumber: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("photos", `vehicle:${fleetNumber}`);
  if (!hasSupabase || !/^[0-9]{3,6}$/.test(fleetNumber)) return null;
  const db = createPublicClient();
  const { data: v } = await db
    .from("vehicles")
    .select("id,fleet_number,model_id,status,reg_number,garage,built_year,in_service_since,old_numbers,length_m,doors,seats,fuel")
    .eq("fleet_number", fleetNumber)
    .maybeSingle();
  if (!v) return null;
  const [photos, holders] = await Promise.all([
    // и снимките, на които колата е като „още автобус“
    db.from("photos").select(PHOTO_COLS).or(`vehicle_id.eq.${v.id},also_fleet.cs.{${fleetNumber}}`).eq("status", "approved").order("created_at", { ascending: false }),
    db.from("vehicle_holders").select("user_id,role,profiles(display_name,avatar_url)").eq("vehicle_id", v.id),
  ]);
  const rows = (photos.data ?? []) as unknown as PhotoRow[];
  return {
    vehicle: v as VehicleDetails,
    photos: rows,
    // рядкостта зависи от „сега“ – смята се тук, в кешираната част (обновява се на минути)
    rarity: vehicleRarity(rows),
    holders: ((holders.data ?? []) as unknown as { user_id: string; role: Holder["role"]; profiles: { display_name: string | null; avatar_url: string | null } | null }[]).map(
      (h) => ({ user_id: h.user_id, role: h.role, display_name: h.profiles?.display_name ?? null, avatar_url: h.profiles?.avatar_url ?? null })
    ),
  };
}

/** Една одобрена снимка + съседните снимки на същата кола (за плъзгане). */
export async function getPhoto(id: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("photos", `photo:${id}`);
  if (!hasSupabase || !UUID_RE.test(id)) return null;
  const db = createPublicClient();
  const { data: p } = await db.from("photos").select(PHOTO_COLS).eq("id", id).eq("status", "approved").maybeSingle();
  if (!p) return null;
  const photo = p as unknown as PhotoRow;
  const { data: siblings } = await db
    .from("photos")
    .select("id")
    .eq("vehicle_id", photo.vehicle_id)
    .eq("status", "approved")
    .order("created_at", { ascending: false });
  const ids = (siblings ?? []).map((s) => s.id as string);
  const i = ids.indexOf(id);
  return { photo, prev: i > 0 ? ids[i - 1] : null, next: i >= 0 && i < ids.length - 1 ? ids[i + 1] : null };
}

export async function getLatestPhotos(limit = 12) {
  "use cache";
  cacheLife("minutes");
  cacheTag("photos");
  if (!hasSupabase) return [];
  const { data } = await createPublicClient()
    .from("photos")
    .select(PHOTO_COLS)
    .eq("status", "approved")
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? []) as unknown as PhotoRow[];
}

/** Снимките на влезлия спотър (всички статуси). Чете бисквитката – само в <Suspense>. */
export async function getMyPhotos(uid: string) {
  const db = await createSessionClient();
  const rows = await allRows<PhotoRow>((a, b) => db.from("photos").select(PHOTO_COLS).eq("user_id", uid).order("created_at", { ascending: false }).order("id").range(a, b));
  // Админът вижда и кошчето през базата – снимките оттам не са „отказани“ и не са за тази страница
  const { data: gone } = await db.from("photo_trash").select("photo_id").limit(1000);
  const trash = new Set((gone ?? []).map((g) => g.photo_id as string));
  const mine = rows.filter((r) => !trash.has(r.id));
  const [withUrls, { data: asked, error }, seen] = await Promise.all([
    withPrivatePreviews(db, mine.filter((r) => r.status !== "approved"), mine),
    db.from("photo_appeals").select("photo_id,status,note").eq("user_id", uid).limit(1000),
    db.rpc("my_photo_views"),
  ]);
  const views = (seen.error ? {} : seen.data ?? {}) as Record<string, number>;
  if (error) console.error("photo_appeals:", error.message);
  const appeals = new Map((asked ?? []).map((a) => [a.photo_id as string, { status: a.status, note: a.note } as Appeal]));
  // undefined = молбите не се заредиха → копчето не се показва; null = още не е молил
  return withUrls.map((p) => ({ ...p, views: views[p.id], appeal: error ? undefined : (appeals.get(p.id) ?? null) }));
}

export type AppealRow = { photo: PhotoRow & { preview?: string }; text: string; created_at: string; by: string | null; mine: boolean };

/** Молбите „Погледнете пак“, които чакат (само за админ – базата пази достъпа). */
export async function getAppeals(adminId: string): Promise<AppealRow[]> {
  const db = await createSessionClient();
  const [{ data, error }, { data: gone }, { count }] = await Promise.all([
    db.from("photo_appeals").select(`text,created_at,rejected_by,rejecter:profiles!rejected_by(display_name),photos(${PHOTO_COLS})`).eq("status", "open").order("created_at").limit(50),
    db.from("photo_trash").select("photo_id").limit(1000),
    db.from("profiles").select("id", { count: "exact" }).eq("role", "admin").neq("id", adminId).limit(1),
  ]);
  if (error) {
    console.error("photo_appeals:", error.message);
    return [];
  }
  type R = { text: string; created_at: string; rejected_by: string | null; rejecter: { display_name: string | null } | null; photos: PhotoRow | null };
  const trash = new Set((gone ?? []).map((g) => g.photo_id as string));
  const rows = (data as unknown as R[]).filter((r) => r.photos && !trash.has(r.photos.id));
  const photos = await withPrivatePreviews(db, rows.map((r) => r.photos as PhotoRow), rows.map((r) => r.photos as PhotoRow));
  // който е отказал снимката, не решава – освен ако е единственият админ
  return rows.map((r, i) => ({ photo: photos[i], text: r.text, created_at: r.created_at, by: r.rejecter?.display_name ?? null, mine: r.rejected_by === adminId && (count ?? 0) > 0 }));
}

export type TrashRow = { id: string; fleet: string; line: string; author: string; preview: string; deleted_at: string; by: string | null; reason: string; note: string | null };

/** Кошчето (само за админ – базата пази достъпа). null = не се зареди. */
export async function getTrash(): Promise<TrashRow[] | null> {
  const db = await createSessionClient();
  const { data, error } = await db
    .from("photo_trash")
    .select("photo_id,deleted_at,reason,note,profiles:deleted_by(display_name),photos(user_id,line,author_name,vehicles(fleet_number))")
    .order("deleted_at", { ascending: false })
    .limit(200);
  if (error) {
    console.error("trash:", error.message);
    return null;
  }
  type R = { photo_id: string; deleted_at: string; reason: string; note: string | null; profiles: { display_name: string | null } | null; photos: { user_id: string | null; line: string; author_name: string | null; vehicles: { fleet_number: string } | null } | null };
  const rows = (data ?? []) as unknown as R[];
  const urls = await store.previews(rows.flatMap((r) => (r.photos?.user_id ? [{ uid: r.photos.user_id, id: r.photo_id }] : [])), 3600, "thumb");
  return rows.map((r) => ({
    id: r.photo_id, fleet: r.photos?.vehicles?.fleet_number ?? "", line: r.photos?.line ?? "", author: r.photos?.author_name ?? "—",
    preview: urls.get(r.photo_id) ?? publicPhotoUrl(r.photo_id, "thumb"), deleted_at: r.deleted_at, by: r.profiles?.display_name ?? null, reason: r.reason, note: r.note,
  }));
}

/** Опашката за админа: най-старите 200 снимки и колко чакат общо. */
export async function getQueue() {
  const db = await createSessionClient();
  const [{ data, count, error }, { data: claims }, { data: usage }] = await Promise.all([
    db.from("photos").select(PHOTO_COLS, { count: "exact" }).eq("status", "pending").order("created_at", { ascending: true }).order("id").limit(200),
    db.from("photo_claims").select("id,photo_id,note,created_at,profiles(display_name)").eq("resolved", false).order("created_at"),
    db.rpc("storage_usage"),
  ]);
  const rows = (data ?? []) as unknown as PhotoRow[];
  if (error) console.error("queue:", error.message);
  const { data: priv } = rows.length
    ? await db.from("photo_private").select("photo_id,taken_at").in("photo_id", rows.map((r) => r.id))
    : { data: [] };
  const takenAt = new Map((priv ?? []).map((p) => [p.photo_id as string, p.taken_at as string | null]));
  const [withUrls, warn] = await Promise.all([withPrivatePreviews(db, rows, rows), queueWarnings(db, rows, takenAt)]);
  return {
    photos: withUrls.map((p) => ({ ...p, taken_at: takenAt.get(p.id) ?? null, warnings: warn.get(p.id) ?? [] })),
    total: count ?? rows.length,
    claims: (claims ?? []) as unknown as { id: number; photo_id: string; note: string | null; created_at: string; profiles: { display_name: string | null } | null }[],
    usage: (usage ?? []) as { bucket: string; files: number; bytes: number }[],
  };
}

/** Подписани (временни) адреси за снимки, които още не са публични. */
async function withPrivatePreviews(
  db: Awaited<ReturnType<typeof createSessionClient>>,
  privateRows: PhotoRow[],
  all: PhotoRow[]
): Promise<(PhotoRow & { preview?: string })[]> {
  void db;
  const map = await store.previews(privateRows.filter((r) => r.user_id).map((r) => ({ uid: r.user_id as string, id: r.id })));
  return all.map((r) => ({ ...r, preview: map.get(r.id) }));
}

/** Снимка на деня: най-харесваната одобрена снимка от последните 7 дни (при равенство – по-новата). */
export async function getPhotoOfDay() {
  "use cache";
  cacheLife("minutes");
  cacheTag("photos");
  if (!hasSupabase) return null;
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const { data } = await createPublicClient()
    .from("photos")
    .select(`${PHOTO_COLS},photo_likes(count)`)
    .eq("status", "approved")
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(200);
  const rows = (data ?? []) as unknown as (PhotoRow & { photo_likes: { count: number }[] })[];
  if (!rows.length) return null;
  const likes = (p: (typeof rows)[number]) => p.photo_likes?.[0]?.count ?? 0;
  const best = rows.reduce((a, b) => (likes(b) > likes(a) ? b : a));
  return { photo: best as PhotoRow, likes: likes(best) };
}

/**
 * Рекламите, които вече са писани на одобрени снимки – за падащото меню при качване
 * (най-честите първо; един и същ текст с различни главни/малки букви се брои заедно).
 */
export async function getAds() {
  "use cache";
  cacheLife("minutes");
  cacheTag("photos");
  if (!hasSupabase) return [] as string[];
  const data = await allRows<{ ad: string | null }>((a, b) => createPublicClient().from("photos").select("ad").eq("status", "approved").not("ad", "is", null).order("id").range(a, b));
  const groups = new Map<string, Map<string, number>>();
  for (const r of data) {
    const ad = (r.ad ?? "").trim().replace(/\s+/g, " ");
    const key = adKey(ad);
    if (!key || saysNoAd(ad)) continue; // „Без реклама“ не е реклама
    const g = groups.get(key) ?? new Map<string, number>();
    g.set(ad, (g.get(ad) ?? 0) + 1);
    groups.set(key, g);
  }
  return [...groups.values()]
    .map((g) => {
      const spellings = [...g.entries()].sort((a, b) => b[1] - a[1]);
      return { ad: spellings[0][0], n: spellings.reduce((s, [, c]) => s + c, 0) };
    })
    .sort((a, b) => b.n - a.n || a.ad.localeCompare(b.ad, "bg"))
    .map((x) => x.ad);
}

/** Общ брой одобрени снимки в сайта (от всички спотъри). */
export async function getPhotoTotal() {
  "use cache";
  cacheLife("minutes");
  cacheTag("photos");
  if (!hasSupabase) return 0;
  const { count } = await createPublicClient().from("photos").select("id", { count: "exact" }).eq("status", "approved").limit(1);
  return count ?? 0;
}

export type TopPeriod = "week" | "month" | "all";
export const TOP_PERIODS: TopPeriod[] = ["week", "month", "all"];
export type TopVehicle = { fleet_number: string; model_id: string; photos: number; cover: string | null };

/** Началото (UTC) на текущата седмица (от понеделник) или месец по софийско време. */
function periodStart(period: "week" | "month", now = new Date()) {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Sofia" }).format(now).split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, period === "month" ? 1 : d));
  if (period === "week") day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  // Колко е часовата разлика на София в този ден (+2 зимно / +3 лятно време)
  const off = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Sofia", timeZoneName: "shortOffset" })
    .formatToParts(day)
    .find((p) => p.type === "timeZoneName")?.value.match(/[+-]\d+/)?.[0];
  return new Date(day.getTime() - Number(off ?? 2) * 3600e3).toISOString();
}

/**
 * Най-сниманите коли: за текущата седмица, текущия месец или за всички времена.
 * Брои се главната кола на всяка одобрена снимка; при равен брой – по-скоро сниманата е първа.
 */
export async function getTopVehicles(period: TopPeriod, limit = 10): Promise<TopVehicle[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("photos");
  if (!hasSupabase) return [];
  const db = createPublicClient();
  if (period === "all") {
    const { data } = await db
      .from("vehicle_photo_stats")
      .select("vehicle_id,fleet_number,photo_count,cover_photo_id")
      .gt("photo_count", 0)
      .order("photo_count", { ascending: false })
      .limit(limit);
    const rows = (data ?? []) as { vehicle_id: number; fleet_number: string; photo_count: number; cover_photo_id: string | null }[];
    if (!rows.length) return [];
    const { data: vs } = await db.from("vehicles").select("id,model_id").in("id", rows.map((r) => r.vehicle_id));
    const models = new Map(((vs ?? []) as { id: number; model_id: string }[]).map((v) => [v.id, v.model_id]));
    return rows.map((r) => ({ fleet_number: r.fleet_number, model_id: models.get(r.vehicle_id) ?? "", photos: Number(r.photo_count), cover: r.cover_photo_id }));
  }
  const { data } = await db
    .from("photos")
    .select("id,vehicles(fleet_number,model_id)")
    .eq("status", "approved")
    .gte("created_at", periodStart(period))
    .order("created_at", { ascending: false })
    .range(0, 4999);
  const counts = new Map<string, TopVehicle>();
  for (const p of (data ?? []) as unknown as { id: string; vehicles: { fleet_number: string; model_id: string } | null }[]) {
    if (!p.vehicles) continue;
    const cur = counts.get(p.vehicles.fleet_number);
    if (cur) cur.photos++;
    else counts.set(p.vehicles.fleet_number, { fleet_number: p.vehicles.fleet_number, model_id: p.vehicles.model_id, photos: 1, cover: p.id });
  }
  // Map пази реда на първата поява (най-новата снимка), а sort е стабилен – при равенство остава по-новата
  return [...counts.values()].sort((a, b) => b.photos - a.photos).slice(0, limit);
}

export type QueueWarning =
  | OldNote
  | LineWarning
  | TripWarning
  | { kind: "future"; date: string }
  | { kind: "similar"; photo_id: string; fleet: string; author: string };

/** Предупрежденията за снимките в опашката: линия/място, дата в бъдещето, прилича на друга снимка. */
async function queueWarnings(
  db: Awaited<ReturnType<typeof createSessionClient>>,
  rows: PhotoRow[],
  takenAt: Map<string, string | null>
): Promise<Map<string, QueueWarning[]>> {
  const out = new Map<string, QueueWarning[]>();
  if (!rows.length) return out;
  const add = (id: string, w: QueueWarning) => out.set(id, [...(out.get(id) ?? []), w]);
  // Стара снимка (поне година преди качването): днешните линии и часове не важат за нея
  const oldDay = new Map(
    rows.flatMap((r) => {
      const at = takenAt.get(r.id);
      const day = r.shot_on ?? (at ? sofiaDay(at) : null);
      return isOld(day, sofiaDay(r.created_at)) ? [[r.id, day!] as const] : [];
    })
  );
  // часът се гледа само ако е от самата снимка и датата не е сменена на ръка; в гаража разписание няма
  const timed = rows.flatMap((r) => {
    const at = takenAt.get(r.id);
    return at && !oldDay.has(r.id) && !r.detour && r.kind !== "depot" && (!r.shot_on || r.shot_on === sofiaDay(at)) ? [{ id: r.id, line: r.line, takenAt: at }] : [];
  });
  const [lines, trips, { data: hashes }] = await Promise.all([
    lineWarnings(rows.filter((r) => !r.detour).map((r) => ({ id: r.id, line: r.line, place: r.place }))).catch(() => new Map<string, LineWarning>()),
    tripWarnings(timed).catch(() => new Map<string, TripWarning>()),
    db.from("photos").select("id,dhash").in("id", rows.map((r) => r.id)),
  ]);
  for (const r of rows) {
    const w = lines.get(r.id);
    const day = oldDay.get(r.id);
    const x = day ? oldNote(day, r.line, w) : w;
    if (x) add(r.id, x);
  }
  for (const [id, w] of trips) add(id, w);
  for (const r of rows) {
    // датата на снимане (посочена или от самата снимка) е след качването
    const uploaded = sofiaDay(r.created_at);
    if (r.shot_on && r.shot_on > uploaded) add(r.id, { kind: "future", date: r.shot_on });
    else {
      const t = takenAt.get(r.id);
      if (t && new Date(t).getTime() > new Date(r.created_at).getTime() + 3600e3) add(r.id, { kind: "future", date: sofiaDay(t) });
    }
  }
  const sims = await Promise.all(
    ((hashes ?? []) as { id: string; dhash: string | null }[])
      .filter((h) => h.dhash)
      .map(async (h) => ({ id: h.id, res: (await db.rpc("find_similar_photos", { p_dhash: h.dhash })).data as { photo_id: string; author_name: string; fleet_number: string }[] | null }))
  );
  for (const { id, res } of sims) {
    const other = (res ?? []).find((x) => x.photo_id !== id);
    if (other) add(id, { kind: "similar", photo_id: other.photo_id, fleet: other.fleet_number, author: other.author_name });
  }
  return out;
}

/** Последните бележки при отказ – за бързо попълване (първо твоите, после на другите админи). */
/** Готови бележки за отказ: последните на всеки админ поотделно (първо моите), за да се виждат и на другия. */
export type NoteGroup = { name: string; mine: boolean; old?: boolean; notes: string[] };
export async function getRejectNotes(uid: string, perAdmin = 8): Promise<NoteGroup[]> {
  const db = await createSessionClient();
  const [{ data }, { data: admins }] = await Promise.all([
    db.from("photos").select("reject_note,reviewed_by").eq("status", "rejected").not("reject_note", "is", null).order("reviewed_at", { ascending: false }).limit(500),
    db.from("profiles").select("id,display_name").eq("role", "admin"),
  ]);
  const rows = (data ?? []) as { reject_note: string; reviewed_by: string | null }[];
  const groups: NoteGroup[] = [...(admins ?? []).map((a) => ({ id: a.id as string | null, name: (a.display_name as string | null) ?? "admin" })), { id: null, name: "" }]
    .sort((a, b) => Number(b.id === uid) - Number(a.id === uid))
    .map((a) => {
      const seen = new Set<string>();
      const notes = rows
        .filter((r) => r.reviewed_by === a.id)
        .map((r) => r.reject_note.trim())
        .filter((n) => n && !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase()))
        .slice(0, perAdmin);
      return { name: a.name, mine: a.id === uid, old: a.id === null, notes };
    });
  return groups.filter((g) => g.notes.length);
}
