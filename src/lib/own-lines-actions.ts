"use server";

import { getCurrentUser } from "./auth";
import { createSessionClient } from "./supabase/server";

export type OwnLine = {
  id: number;
  number: string;
  note: string | null;
  color: string;
  model: string;
  headway: number;
  stops: string[];
  km: number;
  minutes: number;
  author: string | null;
  mine: boolean;
  yes: number;
  no: number;
  my_vote: boolean | null;
};
export type OwnDraft = Pick<OwnLine, "number" | "color" | "model" | "headway" | "stops" | "km" | "minutes"> & { note: string };
type Fail = { error: "login" | "not_approved" | "rate_limit" | "own" | "bad" | "generic" };

const why = (message: string): Fail => {
  const known = ["login", "not_approved", "rate_limit", "own", "bad"] as const;
  return { error: known.find((k) => message === k) ?? "generic" };
};
const clean = (s: unknown, max: number) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export async function saveOwnLineAction(d: OwnDraft): Promise<{ ok: true; id: number } | Fail> {
  if (!(await getCurrentUser())) return { error: "login" };
  const stops = Array.isArray(d.stops) ? d.stops.map((s) => clean(s, 20)) : [];
  const number = clean(d.number, 4).toUpperCase();
  if (!number || stops.length < 2 || stops.length > 60 || !/^#[0-9a-f]{6}$/i.test(d.color)) return { error: "bad" };
  const db = await createSessionClient();
  const { data, error } = await db.rpc("save_own_line", {
    p_number: number, p_note: clean(d.note, 140), p_color: d.color, p_model: d.model, p_headway: Math.round(Number(d.headway)), p_stops: stops, p_km: Math.round(Number(d.km) * 10) / 10, p_minutes: Math.round(Number(d.minutes)),
  });
  return error ? why(error.message) : { ok: true, id: Number(data) };
}

export async function voteOwnLineAction(id: number, yes: boolean | null): Promise<{ ok: true } | Fail> {
  if (!Number.isInteger(id) || (yes !== null && typeof yes !== "boolean")) return { error: "bad" };
  if (!(await getCurrentUser())) return { error: "login" };
  const { error } = await (await createSessionClient()).rpc("vote_own_line", { p_id: id, p_yes: yes });
  return error ? why(error.message) : { ok: true };
}

export async function deleteOwnLineAction(id: number): Promise<{ ok: true } | Fail> {
  if (!Number.isInteger(id)) return { error: "bad" };
  if (!(await getCurrentUser())) return { error: "login" };
  const { error } = await (await createSessionClient()).rpc("delete_own_line", { p_id: id });
  return error ? why(error.message) : { ok: true };
}
