import "server-only";

import { isoNow } from "./photo-shared";
import { createSessionClient } from "./supabase/server";

export type PollView = { id: number; question: string; options: string[]; endsAt: string; open: boolean; counts: number[]; total: number; mine: number | null };

/** Анкетите с броя гласове и моя глас. onlyOpen = само активните. */
export async function getPolls(uid: string | null, onlyOpen = false, limit = 30): Promise<PollView[]> {
  const db = await createSessionClient();
  const nowIso = isoNow();
  let q = db.from("polls").select("id,question,options,ends_at").order("created_at", { ascending: false }).limit(limit);
  if (onlyOpen) q = q.gt("ends_at", nowIso);
  const { data: polls, error } = await q;
  if (error || !polls?.length) return [];
  const ids = polls.map((p) => p.id as number);
  const { data: votes } = await db.from("poll_votes").select("poll_id,user_id,choice").in("poll_id", ids).limit(20000);
  return polls.map((p) => {
    const options = p.options as string[];
    const vs = (votes ?? []).filter((v) => v.poll_id === p.id);
    const counts = options.map((_, i) => vs.filter((v) => v.choice === i).length);
    const mine = uid ? ((vs.find((v) => v.user_id === uid)?.choice as number | undefined) ?? null) : null;
    return { id: p.id as number, question: p.question as string, options, endsAt: p.ends_at as string, open: (p.ends_at as string) > nowIso, counts, total: vs.length, mine };
  });
}
