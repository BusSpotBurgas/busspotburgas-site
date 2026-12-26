import "server-only";

import { cache } from "react";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { hasSupabase } from "./supabase/env";
import { createSessionClient } from "./supabase/server";
import { PERMS, isPerm, type Perm } from "./perms";
import { VIEW_COOKIE, asView } from "./view-as";

export type OnboardingStep = "consent" | "profile" | "holders" | "tour" | "done";

export type Profile = {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  tiktok: string | null;
  role: "spotter" | "admin";
  locale: "bg" | "en";
  age_confirmed: boolean;
  onboarding_step: OnboardingStep;
  role_id: number | null;
  /** градът на спотъра */
  city: string | null;
  /** „За мен“ – откъде е и спотър ли е */
  bio: string | null;
  /** одобрен от админ (чак тогава може да избира титуляри) */
  approved: boolean;
};

export type CurrentUser = {
  id: string;
  email: string;
  emailConfirmed: boolean;
  aal: "aal1" | "aal2";
  /** Има потвърден фактор за 2FA, но още не е въвел кода в тази сесия */
  needsMfa: boolean;
  profile: Profile;
  /** какво позволява ролята му (админът – всичко) */
  perms: Perm[];
};

/** Ролята, чиито разрешения важат, докато админът не одобри профила (същото име като в базата). */
const LIMITED_ROLE = "Само автопарк";
const PROFILE_COLS ="id,display_name,avatar_url,tiktok,role,locale,age_confirmed,onboarding_step,role_id,city,bio,approved,roles(perms)";

/**
 * Влезлият спотър или null. Чете бисквитките – само в <Suspense>.
 * Бързо: пропускът за вход (JWT) се проверява на място (getClaims), без излишно питане до Supabase,
 * и резултатът се помни за цялата заявка (cache) – камбанката, менюто и страницата не питат по 3 пъти.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  if (!hasSupabase) return null;
  await connection(); // винаги при заявка (сесията зависи от часа и бисквитката)
  const view = asView((await cookies()).get(VIEW_COOKIE)?.value);
  if (view === "guest") return null;
  const db = await createSessionClient();
  const { data: c } = await db.auth.getClaims();
  const uid = c?.claims?.sub;
  if (!uid) return null;

  const [{ data: profile }, { data: aal }, { data: sess }] = await Promise.all([
    db.from("profiles").select(PROFILE_COLS).eq("id", uid).single(),
    db.auth.mfa.getAuthenticatorAssuranceLevel(),
    db.auth.getSession(), // само за „потвърден ли е имейлът“ – самоличността идва от проверения JWT
  ]);
  if (!profile) return null;

  // „Виж като спотър“: админът получава само правата на обикновен одобрен спотър
  const asSpotter = view === "spotter" && profile.role === "admin";
  if (asSpotter) Object.assign(profile, { role: "spotter", approved: true, roles: null, role_id: null });

  // Разрешенията от ролята; без роля → ролята по подразбиране
  let rolePerms = ((profile as unknown as { roles: { perms: string[] } | null }).roles?.perms ?? null) as string[] | null;
  if (profile.role !== "admin" && !profile.approved) {
    // Още не е одобрен от админ → само автопаркът (разрешенията на ролята „Само автопарк“)
    const { data: lim } = await db.from("roles").select("perms").eq("name", LIMITED_ROLE).maybeSingle();
    rolePerms = (lim?.perms as string[] | undefined) ?? [];
  } else if (!rolePerms) {
    const { data: def } = await db.from("roles").select("perms").eq("is_default", true).maybeSingle();
    rolePerms = (def?.perms as string[] | undefined) ?? [];
  }
  const perms: Perm[] = profile.role === "admin" ? [...PERMS] : rolePerms.filter(isPerm);

  // Ако по бисквитката още не е потвърден – питаме Supabase (може да е потвърдил току-що)
  let confirmed = Boolean(sess.session?.user?.email_confirmed_at);
  if (!confirmed) {
    const { data } = await db.auth.getUser();
    confirmed = data.user?.id === uid && Boolean(data.user?.email_confirmed_at);
  }

  return {
    id: uid,
    email: (c.claims.email as string | undefined) ?? "",
    emailConfirmed: confirmed,
    aal: !asSpotter && aal?.currentLevel === "aal2" ? "aal2" : "aal1",
    needsMfa: !asSpotter && aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2",
    profile: profile as unknown as Profile,
    perms,
  };
});

/** Изисква вход; иначе праща към страницата за вход. */
export async function requireUser(lang: string, next?: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  if (user.needsMfa) redirect(`/${lang}/mfa${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  return user;
}

/** Къде да отиде спотърът след вход. */
export function afterLoginPath(lang: string, step: OnboardingStep, next?: string | null) {
  if (step !== "done") return `/${lang}/onboarding`;
  return safeNext(next) ?? `/${lang}/me`;
}

/** Пуска само вътрешни пътища (защита от пренасочване към чужд сайт). */
export function safeNext(next?: string | null): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  return next;
}

/** Адресът на сайта, от който идва заявката (за връзките в имейлите и Google). */
export async function siteOrigin(): Promise<string> {
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return host ? `${proto}://${host}` : (process.env.URL ?? "https://busspotburgas.netlify.app");
}

/** Публичният адрес за пренасочване в /auth/* (Netlify иначе дава вътрешния адрес на конкретното пускане). */
export function publicOrigin(req: { headers: Headers; nextUrl: URL }): string {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto") ?? "https";
  if (host && !host.includes("--")) return `${proto}://${host}`;
  return process.env.URL ?? req.nextUrl.origin;
}

/** Позволява ли ролята на спотъра това. */
export function can(user: CurrentUser | null, perm: Perm) {
  return Boolean(user && user.perms.includes(perm));
}
