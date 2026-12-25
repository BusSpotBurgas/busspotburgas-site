import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Avatar } from "@/components/Avatar";
import { SeenBadge } from "@/components/Presence";
import { RoleSelect } from "@/components/AdminRoles";
import { ApproveUser, DeleteUser, UploadBan } from "@/components/AdminHolders";
import { allRows } from "@/lib/all-rows";
import { banActive } from "@/lib/photo-shared";
import { requireUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { laterOf } from "@/lib/seen";
import { createAdminClient } from "@/lib/supabase/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminUsersPage({ params }: PageProps<"/[lang]/admin/users">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-4xl animate-pulse px-4 py-8" />}>
      <Users lang={lang} />
    </Suspense>
  );
}

type Row = {
  id: string;
  email: string;
  name: string | null;
  avatar: string | null;
  role: string;
  roleId: number | null;
  created: string;
  /** кога е бил в сайта; last_sign_in_at е само кога си е писал паролата, а после сайтът го помни с месеци */
  lastSeen: string | null;
  confirmed: boolean;
  providers: string[];
  step: string;
  approved: number;
  pending: number;
  points: number;
  holders: { fleet: string; role: "owner" | "partner"; model: string }[];
  city: string | null;
  bio: string | null;
  /** профилът е одобрен от админ */
  accepted: boolean;
  noHolder: string[];
};

// Ролята и входът с код се проверяват тук, на сървъра. Секретният ключ се ползва САМО след проверката.
async function Users({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/admin/users`);
  const t = await getDictionary(lang);
  if (user.profile.role !== "admin" || user.aal !== "aal2") {
    return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  }

  const admin = createAdminClient();
  const [auth, profiles, photos, points, roles, holders, noHolder, models, { data: bans }] = await Promise.all([
    admin.auth.admin.listUsers({ perPage: 1000 }),
    admin.from("profiles").select("id,display_name,avatar_url,role,onboarding_step,role_id,city,bio,approved,last_seen_at"),
    allRows<{ user_id: string | null; status: string }>((a, b) => admin.from("photos").select("user_id,status").order("id").range(a, b)),
    admin.from("user_points").select("user_id,total"),
    admin.from("roles").select("id,name").order("id"),
    admin.from("vehicle_holders").select("user_id,role,vehicles(fleet_number,model_id)"),
    admin.from("model_no_holder").select("user_id,model_id"),
    admin.from("models").select("id,name,sort_order").order("sort_order"),
    // Спрените за качване
    admin.from("profiles").select("id,upload_banned_until").not("upload_banned_until", "is", null),
  ]);
  const banMap = new Map(((bans ?? []) as { id: string; upload_banned_until: string }[]).filter((b) => banActive(b.upload_banned_until)).map((b) => [b.id, b.upload_banned_until]));
  const modelName = new Map((models.data ?? []).map((m) => [m.id as string, m.name as string]));
  const holderRows = (holders.data ?? []) as unknown as { user_id: string; role: "owner" | "partner"; vehicles: { fleet_number: string; model_id: string } | null }[];
  const roleList = (roles.data ?? []) as { id: number; name: string }[];
  const prof = new Map((profiles.data ?? []).map((p) => [p.id as string, p]));
  const pts = new Map((points.data ?? []).map((p) => [p.user_id as string, Number(p.total)]));
  const count = (uid: string, status: string) => photos.filter((p) => p.user_id === uid && p.status === status).length;

  const rows: Row[] = (auth.data?.users ?? [])
    .map((u) => {
      const p = prof.get(u.id);
      return {
        id: u.id,
        email: u.email ?? "",
        name: (p?.display_name as string | null) ?? null,
        avatar: (p?.avatar_url as string | null) ?? null,
        role: (p?.role as string) ?? "spotter",
        roleId: (p?.role_id as number | null) ?? null,
        created: u.created_at,
        lastSeen: laterOf(p?.last_seen_at as string | null | undefined, u.last_sign_in_at),
        confirmed: Boolean(u.email_confirmed_at),
        providers: (u.app_metadata?.providers as string[] | undefined) ?? [],
        step: (p?.onboarding_step as string) ?? "-",
        approved: count(u.id, "approved"),
        pending: count(u.id, "pending"),
        points: pts.get(u.id) ?? 0,
        city: (p?.city as string | null) ?? null,
        bio: (p?.bio as string | null) ?? null,
        accepted: Boolean(p?.approved) || p?.role === "admin",
        holders: holderRows
          .filter((h) => h.user_id === u.id && h.vehicles)
          .map((h) => ({ fleet: h.vehicles!.fleet_number, role: h.role, model: modelName.get(h.vehicles!.model_id) ?? "" }))
          .sort((a, b) => a.fleet.localeCompare(b.fleet)),
        noHolder: (noHolder.data ?? []).filter((n) => n.user_id === u.id).map((n) => modelName.get(n.model_id as string) ?? String(n.model_id)),
      };
    })
    // Чакащите одобрение – най-отгоре
    .sort((a, b) => Number(a.accepted) - Number(b.accepted) || b.created.localeCompare(a.created));

  const loc = lang === "bg" ? "bg-BG" : "en-GB";
  const when = (s: string | null) => (s ? new Date(s).toLocaleString(loc, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Sofia" }) : "—");
  const u = t.adminUsers;
  const stats = [
    { label: u.total, value: rows.length },
    { label: u.confirmed, value: rows.filter((r) => r.confirmed).length },
    { label: u.finished, value: rows.filter((r) => r.step === "done").length },
    { label: u.withPhotos, value: rows.filter((r) => r.approved > 0).length },
    { label: u.withHolder, value: rows.filter((r) => r.holders.length > 0).length },
    { label: u.waiting, value: rows.filter((r) => !r.accepted).length },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-8">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-sea-600 hover:underline">
        ← {t.admin.title}
      </Link>
      <h1 className="font-display text-3xl font-extrabold">👥 {u.title}</h1>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map((s) => (
          <div key={s.label} className="rounded-card border border-line bg-surface p-4 text-center shadow-card">
            <p className="num text-3xl font-extrabold">{s.value}</p>
            <p className="text-xs text-muted">{s.label}</p>
          </div>
        ))}
      </div>

      <ul className="space-y-3">
        {rows.map((r) => (
          <li key={r.id} className="rounded-card border border-line bg-surface p-4 shadow-card">
            <div className="flex items-start gap-3">
              <Avatar url={r.avatar} name={r.name ?? r.email} size="size-12 text-lg" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  {r.name ? (
                    <Link href={`/${lang}/spotter/${r.id}`} className="font-semibold hover:underline">
                      {r.name}
                    </Link>
                  ) : (
                    <span className="font-semibold text-muted">{u.noName}</span>
                  )}
                  {r.role === "admin" && <span className="rounded-full bg-sea-500 px-2 py-0.5 text-xs font-bold text-white">{u.admin}</span>}
                  {!r.confirmed && <span className="rounded-full bg-sand px-2 py-0.5 text-xs font-semibold">{u.unconfirmed}</span>}
                  {r.step !== "done" && <span className="rounded-full bg-canvas px-2 py-0.5 text-xs text-muted">{u.onboarding}</span>}
                  {!r.accepted && <span className="rounded-full bg-stop/15 px-2 py-0.5 text-xs font-semibold text-stop">⏳ {u.waitingBadge}</span>}
                </div>
                <p className="truncate text-sm text-muted">{r.email}</p>
                <p className="text-sm">📍 {r.city ?? <span className="text-muted">{u.noCity}</span>}</p>
                {r.bio && <p className="mt-1 whitespace-pre-line break-words rounded-lg bg-canvas p-2 text-sm">💬 {r.bio}</p>}
                {r.role !== "admin" && (
                  <div className="mt-2">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <ApproveUser userId={r.id} approved={r.accepted} t={{ approve: u.approve, unapprove: u.unapprove, confirmUnapprove: u.confirmUnapprove, error: t.errors.generic }} />
                      <Link href={`/${lang}/admin/messages/${r.id}`} className="text-xs font-semibold text-sea-600 hover:underline">✉️ {u.write}</Link>
                      <DeleteUser userId={r.id} name={r.name ?? r.email} t={{ del: u.del, confirm1: u.delConfirm1, confirm2: u.delConfirm2, error: t.errors.generic }} />
                    </div>
                    <div className="mt-2">
                      <UploadBan userId={r.id} name={r.name ?? r.email} until={banMap.get(r.id) ?? null} lang={lang} t={{ ban: u.ban, banDay: u.banDay, banWeek: u.banWeek, banForever: u.banForever, banLift: u.banLift, bannedUntil: u.bannedUntil, bannedForever: u.bannedForever, banConfirm: u.banConfirm, error: t.errors.generic }} />
                    </div>
                  </div>
                )}
                {r.role !== "admin" && (
                  <div className="mt-2">
                    <RoleSelect userId={r.id} value={r.roleId} roles={roleList} label={t.roles.role} />
                  </div>
                )}
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
                  <div>
                    <dt className="text-muted">{u.created}</dt>
                    <dd>{when(r.created)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">{u.lastSignIn}</dt>
                    <dd>
                      {when(r.lastSeen)} <SeenBadge iso={r.lastSeen} lang={lang} compact />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted">{u.via}</dt>
                    <dd>{r.providers.map((p) => (p === "google" ? "Google" : u.emailProvider)).join(", ") || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">{u.activity}</dt>
                    <dd>
                      📸 {r.approved}
                      {r.pending ? ` (+${r.pending})` : ""} · ⭐ {r.points}
                    </dd>
                  </div>
                </dl>
                <div className="mt-3 border-t border-line pt-2">
                  <p className="mb-1 text-xs font-semibold text-muted">🚌 {u.holders}</p>
                  {r.holders.length === 0 ? (
                    <p className="text-xs text-muted">{u.noHolders}</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {r.holders.map((h) => (
                        <Link
                          key={h.fleet}
                          href={`/${lang}/bus/${h.fleet}`}
                          title={h.model}
                          className={`rounded-lg border px-2 py-1 text-xs hover:border-sea-300 ${h.role === "owner" ? "border-sea-300 bg-sea-50" : "border-line bg-canvas"}`}
                        >
                          <span className="num font-bold">{h.fleet}</span> · {h.role === "owner" ? u.owner : u.partner}
                        </Link>
                      ))}
                    </div>
                  )}
                  {r.noHolder.length > 0 && (
                    <p className="mt-1.5 text-xs text-muted">
                      {u.noHolderFor}: {r.noHolder.join(", ")}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
