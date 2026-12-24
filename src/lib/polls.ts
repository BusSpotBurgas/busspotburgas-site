import "server-only";

import { allRows } from "./all-rows";
import { isoNow } from "./photo-shared";
import { createAdminClient, createSessionClient } from "./supabase/server";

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
  // Гласовете са лични (RLS) – сървърът ги брои и връща само бройките и моя глас
  const votes = await allRows<{ poll_id: number; user_id: string; choice: number }>((a, b) =>
    createAdminClient().from("poll_votes").select("poll_id,user_id,choice").in("poll_id", ids).order("poll_id").order("user_id").range(a, b)
  );
  return polls.map((p) => {
    const options = p.options as string[];
    const vs = votes.filter((v) => v.poll_id === p.id);
    const counts = options.map((_, i) => vs.filter((v) => v.choice === i).length);
    const mine = uid ? ((vs.find((v) => v.user_id === uid)?.choice) ?? null) : null;
    return { id: p.id as number, question: p.question as string, options, endsAt: p.ends_at as string, open: (p.ends_at as string) > nowIso, counts, total: vs.length, mine };
  });
}

export type PollVoter = { userId: string; name: string; choice: number; at: string };

/** Само за админ страницата: кой, какво и кога е гласувал (най-новите първи). */
export async function getPollVoters(ids: number[]): Promise<Record<number, PollVoter[]>> {
  if (!ids.length) return {};
  const db = await createSessionClient();
  const data = await allRows<{ poll_id: number; user_id: string; choice: number; created_at: string; profiles: { display_name: string | null } | null }>((a, b) =>
    db.from("poll_votes").select("poll_id,user_id,choice,created_at,profiles(display_name)").in("poll_id", ids).order("created_at", { ascending: false }).order("poll_id").order("user_id").range(a, b)
  );
  const out: Record<number, PollVoter[]> = {};
  for (const v of data)
    (out[v.poll_id] ??= []).push({ userId: v.user_id, name: v.profiles?.display_name ?? "—", choice: v.choice, at: v.created_at });
  return out;
}
