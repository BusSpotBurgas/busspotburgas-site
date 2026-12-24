"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "./auth";
import { EVENT_KINDS, type EventKind } from "./chronicle-shared";
import { notifyUsers } from "./notify";
import { createAdminClient, createSessionClient } from "./supabase/server";

type R = { ok: true; pending?: boolean } | { error: "login" | "bus" | "short" | "date" | "url" | "not_holder" | "rate_limit" | "future_date" | "generic" };

/** Титуляр или админ добавя събитие в хрониката. От титуляр → чака одобрение от админ. */
export async function addEventAction(fleet: string, input: { date: string; kind: string; text: string; url?: string }): Promise<R> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  const text = String(input.text ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (text.length < 3) return { error: "short" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return { error: "date" };
  if (!EVENT_KINDS.includes(input.kind as EventKind)) return { error: "generic" };
  // Връзка за потвърждение – по желание, само http(s)
  const url = String(input.url ?? "").trim().slice(0, 500);
  if (url && !/^https?:\/\/[^\s]+\.[^\s]+$/i.test(url)) return { error: "url" };
  const db = await createSessionClient();
  const { data: v } = await db.from("vehicles").select("id").eq("fleet_number", fleet).maybeSingle();
  if (!v) return { error: "bus" };
  const { data, error } = await db.from("vehicle_events").insert({ vehicle_id: v.id, event_date: input.date, kind: input.kind, text, source_url: url || null }).select("status").single();
  if (error || !data) {
    for (const k of ["not_holder", "rate_limit", "future_date"] as const) if (error?.message.includes(k)) return { error: k };
    return { error: "generic" };
  }
  const pending = data.status === "pending";
  if (pending) {
    const { data: admins } = await createAdminClient().from("profiles").select("id").eq("role", "admin");
    await notifyUsers((admins ?? []).map((a) => a.id as string), "chronicle_new", { fleet, author: user.profile.display_name ?? "spotter", text: text.slice(0, 100) });
  }
  revalidatePath("/[lang]/bus/[number]", "page");
  return { ok: true, pending };
}

/** Админ одобрява или отказва; авторът получава известие. */
export async function reviewEventAction(id: number, approve: boolean): Promise<{ ok: true } | { error: string }> {
  const user = await getCurrentUser();
  if (!user || user.profile.role !== "admin" || user.aal !== "aal2") return { error: "not_admin" };
  const db = await createSessionClient();
  const { data, error } = await db
    .from("vehicle_events")
    .update({ status: approve ? "approved" : "rejected" })
    .eq("id", id)
    .select("user_id,text,vehicles(fleet_number)")
    .single();
  if (error || !data) return { error: "generic" };
  const fleet = (data.vehicles as unknown as { fleet_number: string } | null)?.fleet_number ?? "";
  if (data.user_id && data.user_id !== user.id) {
    await notifyUsers([data.user_id as string], approve ? "chronicle_ok" : "chronicle_no", { fleet, text: String(data.text).slice(0, 80) });
  }
  revalidatePath("/[lang]/admin/chronicle", "page");
  if (fleet) revalidatePath("/[lang]/bus/[number]", "page");
  return { ok: true };
}

/** Админът (или авторът на чакащо събитие) го трие. */
export async function deleteEventAction(id: number): Promise<{ ok: true } | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  const db = await createSessionClient();
  const { data, error } = await db.from("vehicle_events").delete().eq("id", id).select("id");
  if (error || !data?.length) return { error: "generic" };
  return { ok: true };
}
