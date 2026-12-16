"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "./auth";
import { notifyUsers } from "./notify";
import { createAdminClient, createSessionClient } from "./supabase/server";

const FIELDS = ["model", "year", "reg", "garage", "status", "since", "tech", "other"] as const;

/** ⚠️ Спотър съобщава за грешни данни на кола → отива при админите */
export async function reportVehicleAction(fleet: string, field: string, text: string): Promise<{ ok: true } | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: "login" };
  if (!FIELDS.includes(field as (typeof FIELDS)[number])) return { error: "generic" };
  const t = String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  if (t.length < 3) return { error: "short" };
  const db = await createSessionClient();
  const { data: v } = await db.from("vehicles").select("id").eq("fleet_number", fleet).maybeSingle();
  if (!v) return { error: "generic" };
  const { error } = await db.from("vehicle_reports").insert({ vehicle_id: v.id, user_id: user.id, field, text: t });
  if (error) return { error: error.message.includes("rate_limit") ? "rate_limit" : error.message.includes("not_approved") ? "not_approved" : "generic" };
  const { data: admins } = await createAdminClient().from("profiles").select("id").eq("role", "admin");
  await notifyUsers((admins ?? []).map((a) => a.id as string), "vehicle_report", { fleet, author: user.profile.display_name ?? "spotter", text: t.slice(0, 100) });
  return { ok: true };
}

/** Админ: оправено / няма грешка */
export async function resolveVehicleReportAction(id: number, status: "done" | "rejected", note: string): Promise<{ ok: true } | { error: string }> {
  const user = await getCurrentUser();
  if (!user || user.profile.role !== "admin" || user.aal !== "aal2") return { error: "not_admin" };
  const db = await createSessionClient();
  const { data, error } = await db
    .from("vehicle_reports")
    .update({ status, admin_note: String(note ?? "").trim().slice(0, 200) || null })
    .eq("id", id)
    .select("user_id,vehicles(fleet_number)")
    .single();
  if (error || !data) return { error: "generic" };
  const fleet = (data.vehicles as unknown as { fleet_number: string } | null)?.fleet_number ?? "";
  if (data.user_id && data.user_id !== user.id) await notifyUsers([data.user_id as string], status === "done" ? "vehicle_report_done" : "vehicle_report_no", { fleet });
  revalidatePath("/[lang]/admin/vehicle-reports", "page");
  return { ok: true };
}
