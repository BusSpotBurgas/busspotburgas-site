"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { allRows } from "./all-rows";
import type { OnboardingStep } from "./auth";
import { photosBase } from "./photo-shared";
import { supabaseUrl } from "./supabase/env";
import { notifyUsers } from "./notify";
import { createAdminClient, createSessionClient } from "./supabase/server";
import type { FormState } from "./auth-actions";
import { BIO_MAX, BIO_MIN, CITIES } from "./cities";

const ORDER: OnboardingStep[] = ["consent", "profile", "holders", "tour", "done"];
const NAME_BAD = /[<>"\\/{}]/;
const TIKTOK_RE = /^[A-Za-z0-9._]{2,24}$/;

/** Сесията се проверява във ВСЯКО действие – не вярваме на браузъра. */
async function session() {
  const db = await createSessionClient();
  const { data } = await db.auth.getUser();
  if (!data.user) throw new Error("not_authenticated");
  return { db, uid: data.user.id, user: data.user };
}

async function advance(db: Awaited<ReturnType<typeof createSessionClient>>, uid: string, to: OnboardingStep) {
  const { data: p } = await db.from("profiles").select("onboarding_step").eq("id", uid).single();
  const cur = ORDER.indexOf((p?.onboarding_step ?? "consent") as OnboardingStep);
  if (ORDER.indexOf(to) > cur) {
    await db.from("profiles").update({ onboarding_step: to }).eq("id", uid);
  }
}

export async function consentAction(_: FormState, f: FormData): Promise<FormState> {
  if (f.get("age") !== "on") return { error: "ageRequired" };
  if (f.get("terms") !== "on") return { error: "termsRequired" };
  const { db, uid } = await session();
  const { error } = await db
    .from("profiles")
    .update({ age_confirmed: true, terms_accepted_at: new Date().toISOString() })
    .eq("id", uid);
  if (error) return { error: "generic" };
  await advance(db, uid, "profile");
  return { ok: true };
}

export async function saveProfileAction(_: FormState, f: FormData): Promise<FormState> {
  const { db, uid } = await session();
  const name = String(f.get("display_name") ?? "").trim().replace(/\s+/g, " ");
  const tiktok = String(f.get("tiktok") ?? "").trim().replace(/^@/, "");
  const avatar = String(f.get("avatar_url") ?? "").trim();
  // Само град от падащото меню
  const city = String(f.get("city") ?? "").trim();
  const bio = String(f.get("bio") ?? "").trim().replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n");

  if (name.length < 2 || name.length > 32 || NAME_BAD.test(name)) return { error: "nameInvalid" };
  if (!tiktok) return { error: "tiktokRequired" };
  if (!TIKTOK_RE.test(tiktok)) return { error: "tiktokInvalid" };
  if (!CITIES.includes(city)) return { error: "cityInvalid" };
  if (bio.length < BIO_MIN || bio.length > BIO_MAX || /[<>]/.test(bio)) return { error: "bioInvalid" };
  // Снимката трябва да е в собствената папка на спотъра в нашия Supabase
  // или негова одобрена снимка (базата проверява, че е негова)
  const avatarPrefix = `${supabaseUrl}/storage/v1/object/public/avatars/${uid}/`;
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const photoAvatar = new RegExp(`^${esc(supabaseUrl)}/storage/v1/object/public/photos-public/[0-9a-f-]{36}/thumb$`);
  const r2Avatar = new RegExp(`^${esc(photosBase)}/[0-9a-f-]{36}/thumb$`);
  if (avatar && !avatar.startsWith(avatarPrefix) && !photoAvatar.test(avatar) && !r2Avatar.test(avatar)) return { error: "avatarType" };

  const { error } = await db
    .from("profiles")
    .update({ display_name: name, tiktok, avatar_url: avatar || null, city, bio })
    .eq("id", uid);
  if (error)
    return { error: error.code === "23505" ? "nameTaken" : error.code === "23514" ? "nameInvalid" : error.message.includes("bad_avatar") ? "avatarType" : "generic" };
  if (f.get("advance") === "1") {
    // Без стъпка за титуляри – първо админът одобрява профила
    await advance(db, uid, "tour");
    after(() => notifyAdminsNewUser(uid, name, city));
  }
  return { ok: true };
}

export type HolderResult = "owner" | "already" | "taken" | "inactive" | "not_found" | "released" | "not_holder" | "has_partners" | "ok" | "has_holders" | "not_approved" | "no_perm" | "error";

/** Нов спотър → известие (и push) до админите, за да го одобрят. */
async function notifyAdminsNewUser(uid: string, name: string, city: string) {
  try {
    const admin = createAdminClient();
    const { data: me } = await admin.from("profiles").select("approved").eq("id", uid).single();
    if (me?.approved) return;
    const { data: admins } = await admin.from("profiles").select("id").eq("role", "admin");
    await notifyUsers((admins ?? []).map((a) => a.id as string), "user_pending", { author: name, text: city });
  } catch (e) {
    console.error("notify admins:", e);
  }
}

export async function claimVehicleAction(fleet: string): Promise<HolderResult> {
  const { db } = await session();
  const { data, error } = await db.rpc("claim_vehicle", { p_fleet_number: String(fleet).slice(0, 10) });
  if (!error) {
    // страницата на колата и автопаркът да покажат новия титуляр веднага
    updateTag(`vehicle:${String(fleet).slice(0, 10)}`);
    updateTag("fleet");
  }
  return error ? "error" : (data as HolderResult);
}

export async function releaseVehicleAction(fleet: string): Promise<HolderResult> {
  const { db } = await session();
  const { data, error } = await db.rpc("release_vehicle", { p_fleet_number: String(fleet).slice(0, 10) });
  if (!error) {
    updateTag(`vehicle:${String(fleet).slice(0, 10)}`);
    updateTag("fleet");
  }
  return error ? "error" : (data as HolderResult);
}

export async function setNoHolderAction(modelId: string, value: boolean): Promise<HolderResult> {
  const { db } = await session();
  const { data, error } = await db.rpc("set_no_holder", { p_model_id: String(modelId).slice(0, 20), p_value: Boolean(value) });
  return error ? "error" : (data as HolderResult);
}

export async function setStepAction(step: OnboardingStep, lang: string) {
  if (!ORDER.includes(step)) return;
  const { db, uid } = await session();
  await advance(db, uid, step);
  if (step === "done") redirect(`/${lang === "en" ? "en" : "bg"}/me`);
}

/** „Изтегли моите данни“ (GDPR) – всичко, което пазим за спотъра. */
export async function exportDataAction(): Promise<string> {
  const { db, uid, user } = await session();
  // Секретният ключ само на сървъра, винаги филтрирано по uid от сесията
  const all = createAdminClient();
  const mine = (table: string, cols = "*", col = "user_id") => all.from(table).select(cols).eq(col, uid);
  // Редове, които може да станат над 1000 за един човек – на части
  const mineAll = async (table: string, cols = "*") => ({ data: await allRows<unknown>((a, b) => mine(table, cols).order("id").range(a, b)) });
  const [profile, holders, noHolder, photos, comments, likes, ratings, follows, points, badges, videos, invitesSent, invitesGot, votes, potmVotes, claims, reports, notifications, push, descriptions, usage, appeals, mates] =
    await Promise.all([
      db.from("profiles").select("*").eq("id", uid).single(),
      db.from("vehicle_holders").select("role,created_at,vehicles(fleet_number,model_id)").eq("user_id", uid),
      db.from("model_no_holder").select("model_id").eq("user_id", uid),
      mineAll("photos", "id,status,kind,line,place,ad,description,rights_shared,width,height,is_night,is_rain,reject_reason,created_at,updated_at,vehicles(fleet_number),photo_private(taken_at)"),
      mine("photo_comments"),
      mine("photo_likes"),
      mine("vehicle_ratings"),
      mine("follows"),
      mineAll("points_ledger"),
      mine("user_badges"),
      mine("videos"),
      mine("holder_invites", "*", "requester_id"),
      mine("holder_invites", "*", "owner_id"),
      mine("owner_votes", "*", "voter_id"),
      mine("potm_votes"),
      mine("photo_claims"),
      mine("reports"),
      mineAll("notifications"),
      mine("push_subscriptions", "endpoint,created_at"),
      mine("vehicle_descriptions", "vehicle_id,pending,pending_at", "pending_by"),
      mine("app_usage", "day,app,map_opens,map_at,last_at"),
      mine("photo_appeals", "photo_id,text,status,note,created_at,decided_at"),
      mine("photo_mates", "photo_id,status,created_at,answered_at"),
    ]);
  return JSON.stringify(
    {
      exported_at: new Date().toISOString(),
      account: {
        id: uid,
        email: user.email,
        created_at: user.created_at,
        email_confirmed_at: user.email_confirmed_at,
        last_sign_in_at: user.last_sign_in_at,
        providers: user.app_metadata?.providers ?? [],
      },
      profile: profile.data,
      holders: holders.data,
      no_holder_models: noHolder.data?.map((r) => r.model_id),
      photos: photos.data,
      comments: comments.data,
      likes: likes.data,
      ratings: ratings.data,
      follows: follows.data,
      points: points.data,
      badges: badges.data,
      videos: videos.data,
      partner_requests_sent: invitesSent.data,
      partner_requests_received: invitesGot.data,
      owner_votes: votes.data,
      photo_of_month_votes: potmVotes.data,
      authorship_claims: claims.data,
      reports: reports.data,
      notifications: notifications.data,
      push_devices: push.data,
      pending_descriptions: descriptions.data,
      app_usage: usage.data,
      second_look_requests: appeals.data,
      tagged_in_photos: mates.data,
    },
    null,
    2
  );
}

/** Спотърът сам изтрива профила си. */
export async function deleteAccountAction(_: FormState, f: FormData): Promise<FormState> {
  const lang = f.get("lang") === "en" ? "en" : "bg";
  const word = lang === "en" ? "DELETE" : "ИЗТРИЙ";
  if (String(f.get("confirm") ?? "").trim() !== word) return { error: "deleteConfirm" };
  const { db, uid } = await session();

  // Снимката на профила
  const { data: files } = await db.storage.from("avatars").list(uid);
  if (files?.length) await db.storage.from("avatars").remove(files.map((x) => `${uid}/${x.name}`));

  const { error } = await createAdminClient().auth.admin.deleteUser(uid);
  if (error) return { error: "generic" };
  await db.auth.signOut();
  redirect(`/${lang}`);
}

/** Спиране/пускане на вид имейли (поканите за ортаци идват винаги – там няма превключвател). */
export async function setEmailPrefAction(key: string, value: boolean) {
  if (!["photo_review", "owner_vote", "challenges", "sales", "news"].includes(key)) return { error: "generic" };
  const { db, uid } = await session();
  const { data: p } = await db.from("profiles").select("email_prefs").eq("id", uid).single();
  const prefs = { ...((p?.email_prefs as Record<string, boolean>) ?? {}), [key]: Boolean(value) };
  const { error } = await db.from("profiles").update({ email_prefs: prefs }).eq("id", uid);
  return error ? { error: "generic" } : { ok: true };
}
