"use server";

import { updateTag } from "next/cache";
import { allRows } from "./all-rows";
import { getCurrentUser } from "./auth";
import { createSessionClient } from "./supabase/server";

export type FindHolder = { user_id: string; name: string; role: "owner" | "partner" };
export type FindBus = { fleet: string; model: string; status: string; reg: string; garage: string; built: string; since: string; historic: boolean; holders: FindHolder[] };
export type FindData = { buses: FindBus[]; people: { id: string; name: string }[]; models: { id: string; name: string }[] };

async function admin() {
  const user = await getCurrentUser();
  return user && user.profile.role === "admin" && user.aal === "aal2" ? user : null;
}

/** Всичко за търсачката на админа – зарежда се веднъж, търсенето е на място. */
export async function adminFindDataAction(): Promise<FindData | { error: string }> {
  if (!(await admin())) return { error: "not_admin" };
  const db = await createSessionClient();
  type V = { fleet_number: string; model_id: string; status: string; reg_number: string | null; garage: string | null; built_year: number | null; in_service_since: string | null; is_historic: boolean; vehicle_holders: { user_id: string; role: "owner" | "partner"; profiles: { display_name: string | null } | null }[] };
  try {
    const [vehicles, people, models] = await Promise.all([
      allRows<V>((a, b) => db.from("vehicles").select("fleet_number,model_id,status,reg_number,garage,built_year,in_service_since,is_historic,vehicle_holders(user_id,role,profiles(display_name))").order("fleet_number").range(a, b)),
      allRows<{ id: string; display_name: string }>((a, b) => db.from("profiles").select("id,display_name").not("display_name", "is", null).order("display_name").order("id").range(a, b)),
      db.from("models").select("id,name").order("sort_order"),
    ]);
    return {
      buses: vehicles.map((v) => ({
        fleet: v.fleet_number, model: v.model_id, status: v.status, reg: v.reg_number ?? "", garage: v.garage ?? "", built: v.built_year ? String(v.built_year) : "", since: v.in_service_since ?? "", historic: v.is_historic,
        holders: (v.vehicle_holders ?? []).map((h) => ({ user_id: h.user_id, name: h.profiles?.display_name ?? "—", role: h.role })),
      })),
      people: people.map((p) => ({ id: p.id, name: p.display_name })),
      models: (models.data ?? []) as { id: string; name: string }[],
    };
  } catch (e) {
    console.error("admin find:", e);
    return { error: "generic" };
  }
}

/** Данните на колата (без статуса – той минава през adminSetStatusAction заради титулярите). */
export async function adminEditVehicleAction(fleet: string, input: { model: string; reg: string; garage: string; built: string; since: string }): Promise<{ ok: true } | { error: string }> {
  if (!(await admin())) return { error: "not_admin" };
  if (!/^[0-9]{3,6}$/.test(fleet)) return { error: "generic" };
  const text = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n) || null;
  const built = text(input.built, 4);
  const since = text(input.since, 10);
  if (built && !(/^\d{4}$/.test(built) && Number(built) >= 1950 && Number(built) <= 2100)) return { error: "year" };
  if (since && (!/^\d{4}-\d{2}-\d{2}$/.test(since) || isNaN(Date.parse(since)))) return { error: "date" };
  const db = await createSessionClient();
  const { data, error } = await db
    .from("vehicles")
    .update({ model_id: String(input.model), reg_number: text(input.reg, 20), garage: text(input.garage, 60), built_year: built ? Number(built) : null, in_service_since: since })
    .eq("fleet_number", fleet)
    .select("id");
  if (error || !data?.length) return { error: "generic" };
  updateTag("fleet");
  updateTag(`vehicle:${fleet}`);
  return { ok: true };
}
