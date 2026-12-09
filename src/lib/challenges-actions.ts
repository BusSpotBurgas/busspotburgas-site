"use server";

import { updateTag } from "next/cache";
import { after } from "next/server";
import { getCurrentUser } from "./auth";
import { challengeText } from "./challenge-text";
import { getFleet } from "./fleet";
import { getDictionary } from "./i18n";
import { layout, sendMail, SITE } from "./mail";
import { notifyUsers } from "./notify";
import { createAdminClient, createSessionClient } from "./supabase/server";

/** awarded = колко спотъри получиха точките веднага (вече бяха изпълнили условието). */
type R = { ok: true; awarded?: number } | { error: "not_admin" | "title" | "param" | "nums" | "dates" | "generic" };
const KINDS = ["vehicles", "model", "line", "kind", "night"];
const PHOTO_KINDS = ["interior", "cab", "depot", "exterior"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

type Input = { title: string; description: string; kind: string; param: string; target: number; points: number; starts_on: string; ends_on: string };

async function admin() {
  const user = await getCurrentUser();
  if (!user || user.profile.role !== "admin" || user.aal !== "aal2") return null;
  return createSessionClient(); // базата пак проверява (RLS + is_admin())
}

/** Проверява и почиства полетата; връща грешка с точната причина. */
function clean(input: Input): { error: Exclude<R, { ok: true }>["error"] } | { row: NewChallenge } {
  const title = String(input.title ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const description = String(input.description ?? "").trim().slice(0, 300) || null;
  const kind = String(input.kind);
  let param: string | null = String(input.param ?? "").trim().slice(0, 40) || null;
  const target = Math.round(Number(input.target));
  const points = Math.round(Number(input.points));
  if (title.length < 3) return { error: "title" };
  if (!KINDS.includes(kind)) return { error: "generic" };
  if (kind === "vehicles" || kind === "night") param = null;
  if (kind === "kind" && !PHOTO_KINDS.includes(param ?? "")) return { error: "param" };
  if ((kind === "model" || kind === "line") && !param) return { error: "param" };
  if (!(target >= 1 && target <= 100) || !(points >= 1 && points <= 1000)) return { error: "nums" };
  if (!DATE.test(input.starts_on) || !DATE.test(input.ends_on) || input.ends_on < input.starts_on) return { error: "dates" };
  return { row: { title, description, kind, param, target, points, starts_on: input.starts_on, ends_on: input.ends_on } };
}

/** Дава точките на всички, които вече изпълняват условието (миграция 0032; без нея – 0). */
async function awardExisting(db: Awaited<ReturnType<typeof createSessionClient>>, id: number) {
  const { data, error } = await db.rpc("check_challenge_all", { p_id: id });
  if (error) {
    console.error("check_challenge_all:", error.message);
    return 0;
  }
  return Number(data ?? 0);
}

export async function createChallengeAction(input: Input): Promise<R> {
  const db = await admin();
  if (!db) return { error: "not_admin" };
  const r = clean(input);
  if ("error" in r) return r;
  const { data, error } = await db.from("challenges").insert(r.row).select("id").single();
  if (error || !data) return { error: "generic" };
  const awarded = await awardExisting(db, Number(data.id));
  updateTag("challenges");
  // Известие + push + имейл до всички – след като админът вече е получил отговор
  after(() => announceChallenge(r.row));
  return { ok: true, awarded };
}

/** Поправка на предизвикателство – без ново известие. Дадените точки не се пипат. */
export async function updateChallengeAction(id: number, input: Input): Promise<R> {
  const db = await admin();
  if (!db) return { error: "not_admin" };
  if (!Number.isInteger(id)) return { error: "generic" };
  const r = clean(input);
  if ("error" in r) return r;
  const { error } = await db.from("challenges").update(r.row).eq("id", id);
  if (error) return { error: "generic" };
  const awarded = await awardExisting(db, id);
  updateTag("challenges");
  return { ok: true, awarded };
}

type NewChallenge = { title: string; description: string | null; kind: string; param: string | null; target: number; points: number; starts_on: string; ends_on: string };

/** „🏁 Ново предизвикателство“ до всеки спотър: в камбанката, push и имейл (освен ако е спрял тези имейли). */
async function announceChallenge(c: NewChallenge) {
  try {
    const admin = createAdminClient();
    const { data: people } = await admin.from("profiles").select("id,locale,email_prefs");
    const ids = (people ?? []).map((p) => p.id as string);
    await notifyUsers(ids, "challenge_new", { text: c.title, count: c.points });

    const fleet = await getFleet();
    const models = new Map(fleet.models.map((m) => [m.id, m.name]));
    const dicts = { bg: await getDictionary("bg"), en: await getDictionary("en") };
    const day = (d: string, l: "bg" | "en") => new Date(`${d}T12:00:00Z`).toLocaleDateString(l === "bg" ? "bg-BG" : "en-GB", { day: "numeric", month: "long" });
    for (const p of people ?? []) {
      if ((p.email_prefs as Record<string, boolean> | null)?.challenges === false) continue;
      const { data: u } = await admin.auth.admin.getUserById(p.id as string);
      if (!u.user?.email) continue;
      const l: "bg" | "en" = p.locale === "en" ? "en" : "bg";
      const t = dicts[l].challenges as unknown as Record<string, string>;
      const title = l === "bg" ? `🏁 Ново предизвикателство: ${c.title}` : `🏁 New challenge: ${c.title}`;
      const lines = [
        challengeText(c, t, models) + (l === "bg" ? ` – +${c.points} точки.` : ` – +${c.points} points.`),
        ...(c.description ? [c.description] : []),
        l === "bg" ? `От ${day(c.starts_on, l)} до ${day(c.ends_on, l)}.` : `From ${day(c.starts_on, l)} to ${day(c.ends_on, l)}.`,
      ];
      const href = `${SITE}/${l}/challenges`;
      await sendMail(
        u.user.email,
        `${title} · busspotburgas`,
        layout({
          title,
          lines,
          button: { label: l === "bg" ? "Виж предизвикателството" : "See the challenge", href },
          footer: l === "bg" ? "Можеш да спреш тези имейли от Настройки." : "You can turn off these emails in Settings.",
        }),
        [title, ...lines, href].join("\n")
      );
    }
  } catch (e) {
    console.error("announce challenge:", e);
  }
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
