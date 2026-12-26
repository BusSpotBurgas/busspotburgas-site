"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "./auth";
import { notifyUsers } from "./notify";
import { createAdminClient, createSessionClient } from "./supabase/server";

export type Voter = { name: string | null; look: number; comfort: number; sound: number; rated_at: string };
const FLEET_RE = /^[0-9]{3,6}$/;
const KNOWN = ["login", "not_approved", "rate_limit", "no_access", "gone", "not_admin"];
const code = (m: string) => KNOWN.find((k) => m.includes(k)) ?? "generic";

async function vehicleId(fleet: string) {
  if (!FLEET_RE.test(fleet)) return null;
  const { data } = await createAdminClient().from("vehicles").select("id").eq("fleet_number", fleet).maybeSingle();
  return (data?.id as number | undefined) ?? null;
}

async function tellAdmins(fleet: string, author: string, holder: boolean, agreed?: string) {
  const { data } = await createAdminClient().from("profiles").select("id").eq("role", "admin");
  await notifyUsers((data ?? []).map((a) => a.id as string), "rating_ask", { fleet, author, role: holder ? "holder" : undefined, text: agreed });
}

/** Искане „кой е оценил тази кола“ – до админа или до титулярите. */
export async function askRatingAction(fleet: string, to: "admin" | "holder"): Promise<{ state: string } | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  const id = await vehicleId(fleet);
  if (!id) return { error: "generic" };
  const db = await createSessionClient();
  const { data, error } = await db.rpc("ask_rating_view", { p_vehicle: id, p_to: to === "holder" ? "holder" : "admin" });
  if (error) return { error: code(error.message) };
  const state = String(data);
  if (state === "open" || state === "holder") {
    const { data: holders } = await createAdminClient().from("vehicle_holders").select("user_id").eq("vehicle_id", id);
    const ids = (holders ?? []).map((h) => h.user_id as string);
    const author = user.profile.display_name ?? "—";
    if (state === "open") await tellAdmins(fleet, author, ids.includes(user.id));
    else await notifyUsers(ids, "rating_ask_holder", { fleet, author });
  }
  return { state };
}

/** Титулярят отговаря: „да“ праща искането при админа. */
export async function answerRatingAction(id: number, fleet: string, yes: boolean): Promise<{ ok: true } | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  const db = await createSessionClient();
  const { data, error } = await db.rpc("answer_rating_request", { p_id: id, p_yes: yes });
  if (error || !data) return { error: code(error?.message ?? "") };
  if (!yes) await notifyUsers([String(data)], "rating_refused", { fleet });
  else {
    const { data: p } = await createAdminClient().from("profiles").select("display_name").eq("id", String(data)).maybeSingle();
    await tellAdmins(fleet, (p?.display_name as string | null) ?? "—", false, user.profile.display_name ?? "—");
  }
  return { ok: true };
}

/** Админът: минути, завинаги или „не“. */
export async function decideRatingAction(id: number, fleet: string, what: string): Promise<{ ok: true } | { error: string }> {
  const db = await createSessionClient();
  const { data, error } = await db.rpc("decide_rating_request", { p_id: id, p_what: what });
  if (error || !data) return { error: code(error?.message ?? "") };
  await notifyUsers([String(data)], what === "no" ? "rating_refused" : "rating_granted", { fleet, count: Number(what) || 0 });
  revalidatePath("/[lang]/admin/ratings", "page");
  return { ok: true };
}

/** Самият списък. Първото отваряне пуска минутите. */
export async function ratingVotersAction(fleet: string): Promise<{ voters: Voter[]; seconds: number | null } | { error: string }> {
  const id = await vehicleId(fleet);
  if (!id) return { error: "generic" };
  const db = await createSessionClient();
  const { data, error } = await db.rpc("rating_voters", { p_vehicle: id });
  if (error) return { error: code(error.message) };
  const rows = (data ?? []) as (Voter & { seconds_left: number | null })[];
  return { voters: rows.map(({ name, look, comfort, sound, rated_at }) => ({ name, look, comfort, sound, rated_at })), seconds: rows[0]?.seconds_left ?? null };
}
