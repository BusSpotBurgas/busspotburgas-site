"use server";

import { after } from "next/server";
import { getCurrentUser } from "./auth";
import { askMates, refreshMates } from "./mates";
import { notifyUsers } from "./notify";
import { MAX_MATES, UUID_RE } from "./photo-shared";
import { createAdminClient, createSessionClient } from "./supabase/server";

type R = { ok?: boolean; error?: string };

/** Авторът добавя с кого е снимал на вече качена снимка. */
export async function tagMatesAction(photoId: string, ids: string[]): Promise<R> {
  const user = await getCurrentUser();
  if (!user || !UUID_RE.test(photoId) || !Array.isArray(ids)) return { error: "generic" };
  const users = ids.filter((x) => typeof x === "string" && UUID_RE.test(x)).slice(0, MAX_MATES);
  if (!users.length) return { error: "generic" };
  const { data: n, error } = await (await createSessionClient()).rpc("tag_mates", { p_photo: photoId, p_users: users });
  if (error) {
    console.error("tag_mates:", error.message);
    return { error: "generic" };
  }
  if (!n) return { error: "nobody" };
  refreshMates(photoId);
  after(() => askMates(photoId));
  return { ok: true };
}

/** Отбелязаният казва дали е бил там. Може да се промени по всяко време. */
export async function answerMateAction(photoId: string, yes: boolean): Promise<R> {
  const user = await getCurrentUser();
  if (!user || !UUID_RE.test(photoId)) return { error: "generic" };
  const { data: author, error } = await (await createSessionClient()).rpc("answer_mate", { p_photo: photoId, p_yes: yes === true });
  if (error) return { error: error.message.includes("gone") ? "gone" : "generic" };
  refreshMates(photoId, user.id);
  if (yes === true && author)
    after(async () => {
      const db = createAdminClient();
      const { data: p } = await db.from("photos").select("vehicles(fleet_number)").eq("id", photoId).maybeSingle();
      const { data: old } = await db.from("notifications").select("id").eq("user_id", author).eq("type", "mate_yes").contains("data", { photo: photoId, ref: user.id }).limit(1);
      if (old?.length) return; // вече знае – не го пращаме при всяко да/не
      await notifyUsers([author as string], "mate_yes", { fleet: (p?.vehicles as unknown as { fleet_number: string } | null)?.fleet_number ?? "", photo: photoId, author: user.profile.display_name ?? "", ref: user.id });
    });
  return { ok: true };
}

/** Авторът маха някого, когото е отбелязал. */
export async function untagMateAction(photoId: string, uid: string): Promise<R> {
  const user = await getCurrentUser();
  if (!user || !UUID_RE.test(photoId) || !UUID_RE.test(uid)) return { error: "generic" };
  const { error } = await (await createSessionClient()).rpc("untag_mate", { p_photo: photoId, p_user: uid });
  if (error) return { error: "generic" };
  refreshMates(photoId, uid);
  return { ok: true };
}
