import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import type { Equip } from "./shop";
import { hasSupabase } from "./supabase/env";
import { createPublicClient } from "./supabase/server";

/** Кой какво е „сложил“ от магазина – за всички спотъри (малко данни, кешира се). */
export async function getCosmetics(): Promise<Record<string, Equip>> {
  "use cache";
  cacheLife("minutes");
  cacheTag("cosmetics");
  if (!hasSupabase) return {};
  const { data, error } = await createPublicClient()
    .from("profiles")
    .select("id,equip_frame,equip_name,equip_cover,equip_title,equip_badge,equip_bg")
    .or("equip_frame.not.is.null,equip_name.not.is.null,equip_cover.not.is.null,equip_title.not.is.null,equip_badge.not.is.null,equip_bg.not.is.null")
    .limit(5000);
  if (error) return {};
  const out: Record<string, Equip> = {};
  for (const r of data ?? []) {
    out[r.id as string] = {
      frame: (r.equip_frame as string | null) ?? null,
      name: (r.equip_name as string | null) ?? null,
      cover: (r.equip_cover as string | null) ?? null,
      title: (r.equip_title as string | null) ?? null,
      badge: (r.equip_badge as string | null) ?? null,
      bg: (r.equip_bg as string | null) ?? null,
    };
  }
  return out;
}
