import "server-only";

import { PHOTO_COLS, type PhotoRow } from "./photo-shared";
import { hasSupabase } from "./supabase/env";
import { createPublicClient, createSessionClient } from "./supabase/server";

// Албуми, запазени снимки и воден знак (миграция 0035). Ако таблиците още ги няма – празно, без грешка.

export type Album = { id: number; user_id: string; title: string; created_at: string; count: number; cover: string | null };
export type WatermarkPos = "br" | "bl" | "tr" | "tl";
export type WatermarkSize = "s" | "m" | "l";

/** Албумите на спотър (публично) – с броя снимки и последната снимка за корица. */
export async function getAlbums(userId: string): Promise<Album[]> {
  if (!hasSupabase) return [];
  const db = createPublicClient();
  const { data, error } = await db
    .from("albums")
    .select("id,user_id,title,created_at,album_photos(photo_id,added_at,photos(id))")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) return [];
  return ((data ?? []) as unknown as (Omit<Album, "count" | "cover"> & { album_photos: { photo_id: string; added_at: string; photos: { id: string } | null }[] })[]).map((a) => {
    const ph = (a.album_photos ?? []).filter((x) => x.photos).sort((x, y) => y.added_at.localeCompare(x.added_at));
    return { id: a.id, user_id: a.user_id, title: a.title, created_at: a.created_at, count: ph.length, cover: ph[0]?.photo_id ?? null };
  });
}

/** Един албум с одобрените му снимки (най-новите първо). */
export async function getAlbum(id: number) {
  if (!hasSupabase || !Number.isSafeInteger(id)) return null;
  const db = createPublicClient();
  const { data: a } = await db.from("albums").select("id,user_id,title,created_at,profiles(display_name)").eq("id", id).maybeSingle();
  if (!a) return null;
  const { data: links } = await db.from("album_photos").select("photo_id,added_at").eq("album_id", id).order("added_at", { ascending: false });
  const ids = ((links ?? []) as { photo_id: string }[]).map((l) => l.photo_id);
  const { data: photos } = ids.length ? await db.from("photos").select(PHOTO_COLS).in("id", ids).eq("status", "approved") : { data: [] };
  const byId = new Map(((photos ?? []) as unknown as PhotoRow[]).map((p) => [p.id, p]));
  return {
    album: a as unknown as { id: number; user_id: string; title: string; created_at: string; profiles: { display_name: string | null } | null },
    photos: ids.map((i) => byId.get(i)).filter((p): p is PhotoRow => Boolean(p)),
  };
}

/** За страницата на снимка: запазил ли я е зрителят и (ако е авторът) в кои негови албуми е. */
export async function getViewerCollect(uid: string, photoId: string, isAuthor: boolean) {
  const db = await createSessionClient();
  const [saved, albums, me] = await Promise.all([
    db.from("photo_saves").select("photo_id").eq("user_id", uid).eq("photo_id", photoId).maybeSingle(),
    isAuthor ? db.from("albums").select("id,title,album_photos(photo_id)").eq("user_id", uid).order("created_at", { ascending: false }) : Promise.resolve({ data: [], error: null }),
    isAuthor ? db.from("profiles").select("cover_url").eq("id", uid).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const list = ((albums.data ?? []) as unknown as { id: number; title: string; album_photos: { photo_id: string }[] }[]).map((a) => ({
    id: a.id,
    title: a.title,
    has: (a.album_photos ?? []).some((x) => x.photo_id === photoId),
  }));
  const cover = (me.data as { cover_url?: string | null } | null)?.cover_url ?? null;
  return { saved: Boolean(saved.data), albums: list, ready: !saved.error, isCover: Boolean(cover && cover.includes(photoId)) };
}

/** „Моите запазени“ – най-новите първо. */
export async function getSavedPhotos(uid: string): Promise<PhotoRow[]> {
  const db = await createSessionClient();
  const { data, error } = await db.from("photo_saves").select("photo_id,created_at").eq("user_id", uid).order("created_at", { ascending: false }).limit(500);
  if (error || !data?.length) return [];
  const ids = (data as { photo_id: string }[]).map((s) => s.photo_id);
  const { data: photos } = await db.from("photos").select(PHOTO_COLS).in("id", ids).eq("status", "approved");
  const byId = new Map(((photos ?? []) as unknown as PhotoRow[]).map((p) => [p.id, p]));
  return ids.map((i) => byId.get(i)).filter((p): p is PhotoRow => Boolean(p));
}

/** Водният знак на спотъра (по подразбиране долу вдясно, среден). */
export async function getWatermark(uid: string): Promise<{ pos: WatermarkPos; size: WatermarkSize }> {
  const db = await createSessionClient();
  const { data } = await db.from("profiles").select("watermark_pos,watermark_size").eq("id", uid).maybeSingle();
  const d = data as { watermark_pos?: WatermarkPos; watermark_size?: WatermarkSize } | null;
  return { pos: d?.watermark_pos ?? "br", size: d?.watermark_size ?? "m" };
}
