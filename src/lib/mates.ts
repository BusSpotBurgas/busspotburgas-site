import "server-only";

import { cacheLife, cacheTag, updateTag } from "next/cache";
import { notifyUsers } from "./notify";
import { PHOTO_COLS, type PhotoRow } from "./photo-shared";
import { createAdminClient, createPublicClient, createSessionClient } from "./supabase/server";
import { hasSupabase } from "./supabase/env";

/** 🤝 „Снимахме заедно“ (0057): авторът отбелязва, другият потвърждава, точките остават за автора. */
export type MateOption = { id: string; name: string; avatar: string | null };
export type Mate = { id: string; name: string };
export type MateState = Mate & { status: "asked" | "yes" | "no" };

/** Спотърите, които могат да бъдат отбелязани. */
export async function getMateOptions(): Promise<MateOption[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("spotters");
  if (!hasSupabase) return [];
  const { data } = await createPublicClient().from("profiles").select("id,display_name,avatar_url").not("display_name", "is", null).or("approved.eq.true,role.eq.admin").order("display_name").limit(1000);
  return (data ?? []).map((p) => ({ id: p.id as string, name: p.display_name as string, avatar: (p.avatar_url as string | null) ?? null }));
}

type Row = { user_id: string; status: MateState["status"]; profiles: { display_name: string | null } | null };
const toMate = (r: Row): MateState => ({ id: r.user_id, name: r.profiles?.display_name ?? "—", status: r.status });

/** Потвърдилите – виждат се от всички до името на автора. */
export async function getPhotoMates(photoId: string): Promise<Mate[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("photos", `photo:${photoId}`);
  if (!hasSupabase) return [];
  const { data, error } = await createPublicClient().from("photo_mates").select("user_id,status,profiles(display_name)").eq("photo_id", photoId).eq("status", "yes").order("id");
  if (error) console.error("photo_mates:", error.message);
  return ((data ?? []) as unknown as Row[]).map(toMate);
}

/** Всички отбелязани, които този човек има право да види (авторът – своите, отбелязаният – себе си). null = не се заредиха. */
export async function getMateStates(photoId: string): Promise<MateState[] | null> {
  const db = await createSessionClient();
  const { data, error } = await db.from("photo_mates").select("user_id,status,profiles(display_name)").eq("photo_id", photoId).order("id");
  return error ? null : ((data ?? []) as unknown as Row[]).map(toMate);
}

/** Чужди снимки, на които спотърът е потвърдил, че е бил (за профила му). */
export async function getMatePhotos(uid: string): Promise<PhotoRow[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("photos", `mates:${uid}`);
  if (!hasSupabase) return [];
  const db = createPublicClient();
  const { data: tags } = await db.from("photo_mates").select("photo_id").eq("user_id", uid).eq("status", "yes").order("id", { ascending: false }).limit(60);
  const ids = (tags ?? []).map((x) => x.photo_id as string);
  if (!ids.length) return [];
  const { data } = await db.from("photos").select(PHOTO_COLS).in("id", ids).eq("status", "approved").order("created_at", { ascending: false });
  return (data ?? []) as unknown as PhotoRow[];
}

/** Пита отбелязаните, които още не са питани. Само за одобрена снимка – преди това не могат да я видят. */
export async function askMates(photoId: string) {
  try {
    const db = createAdminClient();
    const { data: p } = await db.from("photos").select("status,author_name,vehicles(fleet_number)").eq("id", photoId).maybeSingle();
    if (p?.status !== "approved") return;
    const { data: asked, error } = await db
      .from("photo_mates")
      .update({ notified_at: new Date().toISOString() })
      .eq("photo_id", photoId)
      .eq("status", "asked")
      .is("notified_at", null)
      .select("user_id");
    if (error) throw error;
    const fleet = (p.vehicles as unknown as { fleet_number: string } | null)?.fleet_number ?? "";
    await notifyUsers((asked ?? []).map((a) => a.user_id as string), "mate_ask", { fleet, photo: photoId, author: p.author_name ?? "" });
  } catch (e) {
    console.error("askMates:", e);
  }
}

export function refreshMates(photoId: string, uid?: string) {
  updateTag(`photo:${photoId}`);
  if (uid) updateTag(`mates:${uid}`);
}
