"use server";

import { getCurrentUser } from "./auth";
import { publicPhotoUrl } from "./photo-shared";
import { createSessionClient } from "./supabase/server";

// Албуми, ❤️ запазени снимки, корица на профила и воден знак. Базата (RLS) пак проверява всичко.

type R<T = true> = { ok: true; value: T } | { error: string };
const UUID = /^[0-9a-f-]{36}$/i;

/** ❤️ „Запази“ снимка / махни я от запазените. Връща новото състояние. */
export async function toggleSavePhotoAction(photoId: string): Promise<R<boolean>> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  if (!UUID.test(photoId)) return { error: "bad" };
  const db = await createSessionClient();
  const { data: has } = await db.from("photo_saves").select("photo_id").eq("user_id", user.id).eq("photo_id", photoId).maybeSingle();
  const { error } = has
    ? await db.from("photo_saves").delete().eq("user_id", user.id).eq("photo_id", photoId)
    : await db.from("photo_saves").insert({ user_id: user.id, photo_id: photoId });
  return error ? { error: "generic" } : { ok: true, value: !has };
}

/** Нов албум (и по желание – веднага добавя снимка в него). */
export async function createAlbumAction(title: string, photoId?: string): Promise<R<number>> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  const name = String(title ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
  if (!name) return { error: "bad" };
  const db = await createSessionClient();
  const { data, error } = await db.from("albums").insert({ user_id: user.id, title: name }).select("id").single();
  if (error || !data) return { error: "generic" };
  if (photoId && UUID.test(photoId)) await db.from("album_photos").insert({ album_id: data.id, photo_id: photoId });
  return { ok: true, value: data.id as number };
}

export async function renameAlbumAction(id: number, title: string): Promise<R> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  const name = String(title ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
  if (!name || !Number.isSafeInteger(id)) return { error: "bad" };
  const db = await createSessionClient();
  const { error } = await db.from("albums").update({ title: name }).eq("id", id).eq("user_id", user.id);
  return error ? { error: "generic" } : { ok: true, value: true };
}

export async function deleteAlbumAction(id: number): Promise<R> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  if (!Number.isSafeInteger(id)) return { error: "bad" };
  const db = await createSessionClient();
  const { error } = await db.from("albums").delete().eq("id", id).eq("user_id", user.id);
  return error ? { error: "generic" } : { ok: true, value: true };
}

/** Слага/маха своя снимка в свой албум. Връща дали снимката вече е в албума. */
export async function toggleAlbumPhotoAction(albumId: number, photoId: string): Promise<R<boolean>> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  if (!Number.isSafeInteger(albumId) || !UUID.test(photoId)) return { error: "bad" };
  const db = await createSessionClient();
  const { data: has } = await db.from("album_photos").select("photo_id").eq("album_id", albumId).eq("photo_id", photoId).maybeSingle();
  const { error } = has
    ? await db.from("album_photos").delete().eq("album_id", albumId).eq("photo_id", photoId)
    : await db.from("album_photos").insert({ album_id: albumId, photo_id: photoId });
  return error ? { error: "generic" } : { ok: true, value: !has };
}

/** Корица на профила от своя одобрена снимка (null = махни корицата). */
export async function setCoverFromPhotoAction(photoId: string | null): Promise<R<string | null>> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  if (photoId !== null && !UUID.test(photoId)) return { error: "bad" };
  const db = await createSessionClient();
  if (photoId) {
    const { data: p } = await db.from("photos").select("id").eq("id", photoId).eq("user_id", user.id).eq("status", "approved").maybeSingle();
    if (!p) return { error: "bad" };
  }
  const url = photoId ? publicPhotoUrl(photoId, "display") : null;
  const { error } = await db.from("profiles").update({ cover_url: url }).eq("id", user.id);
  return error ? { error: "generic" } : { ok: true, value: url };
}

/** Къде да е водният знак и колко голям (важи за следващите качени снимки). */
export async function setWatermarkAction(pos: string, size: string): Promise<R> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  if (!["br", "bl", "tr", "tl"].includes(pos) || !["s", "m", "l"].includes(size)) return { error: "bad" };
  const db = await createSessionClient();
  const { error } = await db.from("profiles").update({ watermark_pos: pos, watermark_size: size }).eq("id", user.id);
  return error ? { error: "generic" } : { ok: true, value: true };
}
