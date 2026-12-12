import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { hasSupabase } from "./supabase/env";
import { createPublicClient, createSessionClient } from "./supabase/server";

export type ChallengeKind = "vehicles" | "model" | "line" | "kind" | "night";
export type Challenge = {
  id: number;
  title: string;
  description: string | null;
  kind: ChallengeKind;
  param: string | null;
  target: number;
  points: number;
  starts_on: string;
  ends_on: string;
};

export const sofiaToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Sofia" });

/** Предизвикателствата: текущи, предстоящи и приключили през последните 30 дни. */
export async function getChallenges(): Promise<Challenge[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("challenges");
  if (!hasSupabase) return [];
  const from = new Date(Date.now() - 30 * 864e5).toLocaleDateString("en-CA", { timeZone: "Europe/Sofia" });
  const { data } = await createPublicClient()
    .from("challenges")
    .select("id,title,description,kind,param,target,points,starts_on,ends_on")
    .gte("ends_on", from)
    .order("starts_on", { ascending: false });
  return (data ?? []) as Challenge[];
}

/** Докъде е стигнал влезлият спотър: одобрени коли + чакащи одобрение (чете бисквитката – само в <Suspense>). */
export async function getMyChallengeProgress(): Promise<Map<number, { done: number; pending: number }>> {
  const db = await createSessionClient();
  const { data } = await db.rpc("my_challenges");
  return new Map(
    ((data ?? []) as { challenge_id: number; done: number; pending?: number }[]).map((r) => [
      Number(r.challenge_id),
      { done: r.done ?? 0, pending: r.pending ?? 0 }, // pending липсва преди миграция 0032
    ])
  );
}

/** Днешната „Мисия на деня“ (еднодневно предизвикателство, което дневната задача създава). */
export async function getMissionToday(): Promise<{ id: number; line: string; points: number } | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("challenges");
  if (!hasSupabase) return null;
  const { data } = await createPublicClient()
    .from("challenges")
    .select("id,param,points")
    .like("title", "Мисия на деня%")
    .eq("starts_on", sofiaToday())
    .limit(1)
    .maybeSingle();
  return data ? { id: data.id as number, line: (data.param as string) ?? "", points: data.points as number } : null;
}
