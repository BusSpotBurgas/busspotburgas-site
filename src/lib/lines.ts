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

/** Дестинация за пулта Mobitec: код (Dest), линия, текст отпред и отстрани. */
export type SignDestination = { code: number; line: string; kind: LineKind; front: string; side: string };

/** Кратко име за страничната табела: „Терминал Славейков“ → „Славейков“, „Банево, Околчица“ → „Банево“. */
function shortStop(s: string) {
  return s.replace(/^Терминал\s+/, "").replace(/^Автогара\s+/, "Автогара ").split(",")[0].trim();
}

/** Всички дестинации за симулатора на табелите – по една за всяка посока на всяка линия. */
export async function getSignDestinations(): Promise<SignDestination[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("lines");
  if (!hasSupabase) return [];
  const db = createPublicClient();
  const [{ data: lines }, { data: dirs }] = await Promise.all([
    db.from("transit_lines").select("id,kind,name,sort_order").order("sort_order"),
    db.from("transit_directions").select("line_id,direction,headsign,stops").order("direction"),
  ]);
  const out: SignDestination[] = [];
  for (const l of (lines ?? []) as (TransitLine & { sort_order: number })[]) {
    for (const d of ((dirs ?? []) as (Direction & { line_id: string })[]).filter((x) => x.line_id === l.id)) {
      const first = d.stops[0] ?? "";
      const last = d.stops.at(-1) ?? d.headsign ?? "";
      const circular = first === last;
      const front = circular && l.name ? l.name.replace(/ – /g, " - ") + " - " + shortStop(first) : `${first} - ${last}`;
      out.push({ code: out.length + 1, line: l.id, kind: l.kind, front, side: shortStop(d.headsign ?? last) });
    }
  }
  return out;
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
