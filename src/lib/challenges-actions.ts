"use server";

import { updateTag } from "next/cache";
import { getCurrentUser } from "./auth";
import { createSessionClient } from "./supabase/server";

type R = { ok: true } | { error: string };
const KINDS = ["vehicles", "model", "line", "kind", "night"];
const PHOTO_KINDS = ["interior", "cab", "depot", "exterior"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

async function admin() {
  const user = await getCurrentUser();
  if (!user || user.profile.role !== "admin" || user.aal !== "aal2") return null;
  return createSessionClient(); // базата пак проверява (RLS + is_admin())
}

export async function createChallengeAction(input: {
  title: string;
  description: string;
  kind: string;
  param: string;
  target: number;
  points: number;
  starts_on: string;
  ends_on: string;
}): Promise<R> {
  const db = await admin();
  if (!db) return { error: "not_admin" };
  const title = String(input.title ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const description = String(input.description ?? "").trim().slice(0, 300) || null;
  const kind = String(input.kind);
  let param: string | null = String(input.param ?? "").trim().slice(0, 40) || null;
  const target = Math.round(Number(input.target));
  const points = Math.round(Number(input.points));
  if (title.length < 3 || !KINDS.includes(kind)) return { error: "generic" };
  if (kind === "vehicles" || kind === "night") param = null;
  if (kind === "kind" && !PHOTO_KINDS.includes(param ?? "")) return { error: "generic" };
  if ((kind === "model" || kind === "line") && !param) return { error: "generic" };
  if (!(target >= 1 && target <= 100) || !(points >= 1 && points <= 1000)) return { error: "generic" };
  if (!DATE.test(input.starts_on) || !DATE.test(input.ends_on) || input.ends_on < input.starts_on) return { error: "dates" };
  const { error } = await db.from("challenges").insert({ title, description, kind, param, target, points, starts_on: input.starts_on, ends_on: input.ends_on });
  if (error) return { error: "generic" };
  updateTag("challenges");
  return { ok: true };
}

export async function deleteChallengeAction(id: number): Promise<R> {
  const db = await admin();
  if (!db) return { error: "not_admin" };
  if (!Number.isInteger(id)) return { error: "generic" };
  const { error } = await db.from("challenges").delete().eq("id", id);
  if (error) return { error: "generic" };
  updateTag("challenges");
  return { ok: true };
}
