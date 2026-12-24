import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { hasSupabase } from "./supabase/env";
import { createPublicClient } from "./supabase/server";

export type LineKind = "bus" | "express" | "trolley";
export type TransitLine = { id: string; kind: LineKind; name: string | null; notes?: string | null };
export type Direction = {
  direction: number;
  headsign: string | null;
  stops: string[];
  weekday: string[];
  saturday: string[];
  sunday: string[];
};

/** Всички линии + кога са обновени разписанията. */
export async function getLines() {
  "use cache";
  cacheLife("minutes");
  cacheTag("lines");
  if (!hasSupabase) return { lines: [] as TransitLine[], importedAt: null as string | null };
  const db = createPublicClient();
  const [{ data }, { data: meta }] = await Promise.all([
    db.from("transit_lines").select("id,kind,name").order("sort_order"),
    db.from("transit_meta").select("key,value"),
  ]);
  const m = new Map((meta ?? []).map((r) => [r.key as string, r.value as string]));
  return { lines: (data ?? []) as TransitLine[], importedAt: m.get("imported_at") ?? null, source: m.get("source") ?? null };
}

/** Една линия с посоките ѝ. id идва от адреса – проверява се. */
export async function getLine(id: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("lines");
  if (!hasSupabase || !/^[0-9A-Za-zА-Яа-я\-]{1,12}$/.test(id)) return null;
  const db = createPublicClient();
  const { data: line } = await db.from("transit_lines").select("id,kind,name,notes").eq("id", id).maybeSingle();
  if (!line) return null;
  const { data: dirs } = await db
    .from("transit_directions")
    .select("direction,headsign,stops,weekday,saturday,sunday")
    .eq("line_id", id)
    .order("direction");
  return { line: line as TransitLine, directions: (dirs ?? []) as Direction[] };
}

/** Часовете на тръгване в минути от полунощ [делник, събота, неделя] – за картата на линиите. */
export type LineTimes = Record<string, { head: string | null; days: [number[], number[], number[]] }[]>;

export async function getLineTimes(): Promise<LineTimes> {
  "use cache";
  cacheLife("minutes");
  cacheTag("lines");
  if (!hasSupabase) return {};
  const { data } = await createPublicClient()
    .from("transit_directions")
    .select("line_id,headsign,weekday,saturday,sunday")
    .order("line_id")
    .order("direction");
  const min = (list: string[] | null) => (list ?? []).map((s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5)));
  const out: LineTimes = {};
  for (const d of data ?? []) (out[d.line_id] ??= []).push({ head: d.headsign, days: [min(d.weekday), min(d.saturday), min(d.sunday)] });
  return out;
}
