"use server";

import { getCurrentUser } from "./auth";
import { publicPhotoUrl } from "./photo-shared";
import { createSessionClient } from "./supabase/server";

type R<T = true> = { ok: true; value: T } | { error: string };
const UUID = /^[0-9a-f-]{36}$/i;

/** ⭐ Любима кола: добавя/маха. Връща новото състояние. */
export async function toggleFavoriteAction(fleet: string): Promise<R<boolean>> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  if (!/^[0-9A-Za-z-]{1,10}$/.test(fleet)) return { error: "bad" };
  const db = await createSessionClient();
  const { data: v } = await db.from("vehicles").select("id").eq("fleet_number", fleet).maybeSingle();
  if (!v) return { error: "bad" };
  const { data: has } = await db.from("favorites").select("vehicle_id").eq("user_id", user.id).eq("vehicle_id", v.id).maybeSingle();
  const { error } = has
    ? await db.from("favorites").delete().eq("user_id", user.id).eq("vehicle_id", v.id)
    : await db.from("favorites").insert({ user_id: user.id, vehicle_id: v.id });
  return error ? { error: "generic" } : { ok: true, value: !has };
}

/** Аватар от своя одобрена снимка (null = махни аватара). Базата проверява, че снимката е твоя. */
export async function setAvatarFromPhotoAction(photoId: string | null): Promise<R<string | null>> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  if (photoId !== null && !UUID.test(photoId)) return { error: "bad" };
  const url = photoId ? publicPhotoUrl(photoId, "thumb") : null;
  const db = await createSessionClient();
  const { error } = await db.from("profiles").update({ avatar_url: url }).eq("id", user.id);
  return error ? { error: "generic" } : { ok: true, value: url };
}

/** Глас в дуел: winner е по-хубавата от двете снимки. */
export async function duelVoteAction(winner: string, loser: string): Promise<R> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  if (!UUID.test(winner) || !UUID.test(loser) || winner === loser) return { error: "bad" };
  const db = await createSessionClient();
  const { error } = await db.from("duel_votes").insert({ user_id: user.id, winner, loser });
  if (error) return { error: error.message.includes("rate_limit") ? "rate_limit" : error.code === "23505" ? "dup" : "generic" };
  return { ok: true, value: true };
}
