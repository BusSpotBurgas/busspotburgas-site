import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { hasLocale, type Locale } from "@/lib/i18n";
import { createSessionClient } from "@/lib/supabase/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };

const PAGE = 100;

type Row = {
  id: number;
  admin_id: string | null;
  admin_name: string | null;
  action: string;
  target_table: string | null;
  target_id: string | null;
  details: { changes?: Record<string, unknown>; about?: { fleet?: string; name?: string; user?: string; email?: string; city?: string }; text?: string; count?: number; method?: string; reason?: string; note?: string | null; emailed?: boolean };
  created_at: string;
};

const TABLES: Record<string, string> = {
  photos: "📷 Снимка",
  profiles: "👤 Профил",
  roles: "🎭 Роля",
  vehicles: "🚌 Кола",
  models: "🚍 Модел",
  vehicle_holders: "🛡 Титуляр",
  model_no_holder: "🚫 „Нямам титуляр“",
  challenges: "🎯 Предизвикателство",
  ideas: "💡 Идея",
  photo_comments: "🗨️ Коментар",
  videos: "🎥 Видео",
  reports: "🚩 Сигнал",
  photo_appeals: "👀 Молба за втори поглед",
  photo_claims: "⚖️ Спор за авторство",
  owner_elections: "🗳 Гласуване за собственик",
  monthly_awards: "🏆 Награда на месеца",
  admin_messages: "💬 Съобщение",
  vehicle_descriptions: "📝 Описание на кола",
  admin_allowlist: "✅ Разрешен имейл",
  blocked_email_domains: "⛔ Блокиран домейн",
  holder_invites: "🤝 Покана за ортак",
  notifications: "📢 Новина",
};

const FIELDS: Record<string, string> = {
  status: "статус", approved: "одобрен", approved_at: "одобрен на", role_id: "роля", role: "роля", line: "линия", place: "място",
  ad: "реклама", description: "описание", vehicle_id: "кола", kind: "вид", bonuses: "бонуси", reject_reason: "причина",
  reject_note: "бележка", is_night: "нощна", is_rain: "дъждовна", shot_on: "дата на снимане", also_fleet: "още коли",
  lat: "точка (ш)", lon: "точка (д)", display_name: "име", city: "град", bio: "за мен", tiktok: "TikTok",
  fleet_number: "номер", title: "заглавие", body: "текст", perms: "права", resolved: "решено", pending: "чакащо",
  edited_by_admin: "поправена от админ", reviewed_at: "прегледана", reviewed_by: "прегледал", avatar_url: "снимка на профила",
  name: "име", is_default: "по подразбиране", points: "точки", target: "цел", starts_on: "от", ends_on: "до",
  admin_note: "бележка от админа", winner_id: "победител", reg_number: "рег. номер", garage: "гараж", model_id: "модел",
};

const SKIP = new Set(["id", "created_at", "updated_at", "dhash", "width", "height", "author_name", "user_id", "search", "read_by_user_at", "read_by_admin_at", "from_admin"]);

const show = (v: unknown): string => {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "да" : "не";
  const s = Array.isArray(v) ? v.join(", ") || "—" : typeof v === "object" ? JSON.stringify(v) : String(v);
  return s.length > 90 ? s.slice(0, 88) + "…" : s;
};

/** Кратко описание на действието на човешки език. */
function summary(r: Row): string {
  const c = r.details.changes ?? {};
  const ch = (k: string) => (c[k] as { from?: unknown; to?: unknown } | undefined) ?? undefined;
  const a = r.details.about ?? {};
  switch (r.action) {
    case "login": return `влезе в профила (${r.details.method === "google" ? "Google" : "имейл и парола"})`;
    case "news": return `изпрати новина до всички (${r.details.count ?? 0} души): „${show(r.details.text)}“`;
    case "delete_user": return `ИЗТРИ профила на ${a.name ?? "?"}${a.email ? ` (${a.email})` : ""}`;
    case "delete_photo": return `премести в кошчето снимка${a.fleet ? ` на ${a.fleet}` : ""}${a.user ? ` от ${a.user}` : ""} – причина: ${r.details.reason ?? "?"}${r.details.note ? ` (${r.details.note})` : ""}${r.details.emailed ? " · имейл до автора" : ""}`;
    case "coins": return `${Number(r.details.count) < 0 ? "махна" : "даде"} ${Math.abs(Number(r.details.count ?? 0))} монети ${Number(r.details.count) < 0 ? "от" : "на"} ${a.name ?? "?"}${r.details.note ? ` („${r.details.note}“)` : ""}`;
    case "gift": return `подари „${r.details.text ?? "?"}“ на ${a.name ?? "?"}${r.details.note ? ` („${r.details.note}“)` : ""}`;
    case "code_add": return `пусна код за награда ${r.target_id} (${r.details.count ?? 0} монети)`;
    case "code_stop": return `спря код за награда ${r.target_id}`;
    case "sale_add": return `пусна намаление -${r.details.count ?? 0}% в магазина`;
    case "sale_stop": return `спря намаление -${r.details.count ?? 0}% в магазина`;
    case "scrap_holders": return `бракува ${a.fleet ?? "?"} и махна титулярите ѝ (${r.details.count ?? 0})`;
  }
  const t = r.target_table ?? "";
  if (t === "photos" && r.action === "update") {
    const st = ch("status");
    if (st?.to === "approved" && st.from === "rejected") return `върна снимка${a.fleet ? ` на ${a.fleet}` : ""}${a.user ? ` от ${a.user}` : ""}`;
    if (st?.to === "approved") return `одобри снимка${a.fleet ? ` на ${a.fleet}` : ""}${a.user ? ` от ${a.user}` : ""}`;
    if (st?.to === "rejected") return `отказа снимка${a.fleet ? ` на ${a.fleet}` : ""}${a.user ? ` от ${a.user}` : ""}`;
  }
  if (t === "photo_appeals") return `погледна пак отказана снимка${a.user ? ` от ${a.user}` : ""} и ${ch("status")?.to === "accepted" ? "я одобри" : "остави отказа"}`;
  if (t === "profiles" && r.action === "update") {
    const ap = ch("approved");
    if (ap?.to === true) return `одобри профила на ${a.name ?? "?"}`;
    if (ap?.to === false) return `махна одобрението на ${a.name ?? "?"}`;
    if (ch("role_id")) return `смени ролята на ${a.name ?? "?"}`;
  }
  if (t === "admin_messages" && r.action === "insert") return `писа на ${a.user ?? "спотър"}`;
  const verb = r.action === "insert" ? "добави" : r.action === "delete" ? "изтри" : "промени";
  const what = (TABLES[t] ?? t).replace(/^\S+\s/, "").toLowerCase();
  const who = a.fleet ? ` · ${a.fleet}` : a.name ? ` · ${a.name}` : a.user ? ` · ${a.user}` : "";
  return `${verb}: ${what}${who}`;
}

function link(r: Row, lang: string): string | null {
  const a = r.details.about ?? {};
  const c = r.details.changes ?? {};
  if ((r.target_table === "photos" || r.target_table === "photo_appeals") && r.target_id && r.action !== "delete") return `/${lang}/photo/${r.target_id}`;
  if (r.target_table === "profiles" && r.target_id && r.action !== "delete" && r.action !== "delete_user") return `/${lang}/spotter/${r.target_id}`;
  if (r.target_table === "admin_messages") {
    const uid = (c.user_id as string | undefined) ?? null;
    return uid ? `/${lang}/admin/messages/${uid}` : `/${lang}/admin/messages`;
  }
  if (a.fleet) return `/${lang}/bus/${a.fleet}`;
  return null;
}

export default async function AdminLogPage({ params, searchParams }: PageProps<"/[lang]/admin/log">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-4xl animate-pulse px-4 py-8" />}>
      <Log lang={lang} searchParams={searchParams} />
    </Suspense>
  );
}

async function Log({ lang, searchParams }: { lang: Locale; searchParams: PageProps<"/[lang]/admin/log">["searchParams"] }) {
  const user = await requireUser(lang, `/${lang}/admin/log`);
  if (user.profile.role !== "admin" || user.aal !== "aal2") {
    return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">Само за админи (с вход с код).</p>;
  }
  const sp = await searchParams;
  const who = typeof sp.who === "string" && /^[0-9a-f-]{36}$/i.test(sp.who) ? sp.who : "";
  const what = typeof sp.what === "string" && (sp.what in TABLES || ["login", "other", "coins"].includes(sp.what)) ? sp.what : "";
  const before = typeof sp.before === "string" && /^\d+$/.test(sp.before) ? Number(sp.before) : 0;

  const db = await createSessionClient(); // базата пуска само админи (RLS)
  let q = db.from("admin_log").select("id,admin_id,admin_name,action,target_table,target_id,details,created_at").order("id", { ascending: false }).limit(PAGE);
  if (who) q = q.eq("admin_id", who);
  if (what === "login") q = q.eq("action", "login");
  else if (what === "other") q = q.in("action", ["news", "delete_user", "scrap_holders", "delete_photo"]);
  else if (what === "coins") q = q.in("action", ["coins", "gift", "code_add", "code_stop", "sale_add", "sale_stop"]);
  else if (what) q = q.eq("target_table", what);
  if (before) q = q.lt("id", before);
  const [{ data }, { data: admins }] = await Promise.all([q, db.from("profiles").select("id,display_name").eq("role", "admin").order("display_name")]);
  const rows = (data ?? []) as Row[];

  const day = (s: string) => new Date(s).toLocaleDateString("bg-BG", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Sofia" });
  const time = (s: string) => new Date(s).toLocaleTimeString("bg-BG", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Europe/Sofia" });
  const href = (o: Record<string, string | number>) => {
    const p = new URLSearchParams();
    const all = { who, what, ...o };
    for (const [k, v] of Object.entries(all)) if (v) p.set(k, String(v));
    const s = p.toString();
    return `/${lang}/admin/log${s ? `?${s}` : ""}`;
  };
  const chip = (on: boolean) => `rounded-full px-3 py-1 text-sm font-semibold ${on ? "bg-sea-500 text-white" : "border border-line bg-surface hover:border-sea-300"}`;

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-8">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-sea-600 hover:underline">← Админ панел</Link>
      <div>
        <h1 className="font-display text-3xl font-extrabold">📜 Дневник на админите</h1>
        <p className="mt-1 text-sm text-muted">
          Всяко действие на админ се записва автоматично: кой, кога и какво е променил. Дневникът не може да се трие или променя – от никого.
        </p>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Link href={href({ who: "" })} className={chip(!who)}>Всички админи</Link>
          {(admins ?? []).map((a) => (
            <Link key={a.id as string} href={href({ who: a.id as string })} className={chip(who === a.id)}>
              {a.display_name as string}
            </Link>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Link href={href({ what: "" })} className={chip(!what)}>Всичко</Link>
          <Link href={href({ what: "login" })} className={chip(what === "login")}>🔑 Входове</Link>
          <Link href={href({ what: "other" })} className={chip(what === "other")}>⚠️ Новини, изтрити профили и снимки</Link>
          <Link href={href({ what: "coins" })} className={chip(what === "coins")}>🪙 Монети и подаръци</Link>
          {["photos", "profiles", "vehicles", "vehicle_holders", "photo_comments", "videos", "challenges", "ideas", "admin_messages", "roles"].map((t) => (
            <Link key={t} href={href({ what: t })} className={chip(what === t)}>{TABLES[t]}</Link>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-card border border-line bg-surface p-8 text-center text-muted">Още няма записи.</p>
      ) : (
        <ol className="space-y-2">
          {rows.map((r, i) => {
            const d = day(r.created_at);
            const head = i === 0 || day(rows[i - 1].created_at) !== d ? <li key={`d${r.id}`} className="pt-3 text-xs font-bold uppercase tracking-wider text-muted">{d}</li> : null;
            const changes = Object.entries(r.details.changes ?? {}).filter(([k]) => !SKIP.has(k));
            const l = link(r, lang);
            const danger = r.action === "delete" || r.action === "delete_user" || r.action === "delete_photo";
            return [
              head,
              <li key={r.id} className={`rounded-xl border bg-surface p-3 text-sm shadow-card ${danger ? "border-scrapped/40" : "border-line"}`}>
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="num text-xs text-muted">{time(r.created_at)}</span>
                  <b>{r.admin_name ?? "?"}</b>
                  <span className={danger ? "font-semibold text-scrapped" : ""}>{summary(r)}</span>
                  {r.target_table && <span className="rounded bg-canvas px-1.5 py-0.5 text-xs text-muted">{TABLES[r.target_table] ?? r.target_table}</span>}
                  {l && <Link href={l} className="text-xs font-semibold text-sea-600 hover:underline">отвори →</Link>}
                </div>
                {changes.length > 0 && (
                  <details className="mt-1.5">
                    <summary className="cursor-pointer text-xs text-muted">подробно ({changes.length})</summary>
                    <dl className="mt-1.5 grid grid-cols-1 gap-x-3 gap-y-0.5 text-xs sm:grid-cols-[auto_1fr]">
                      {changes.map(([k, v]) => {
                        const fv = r.action === "update" && v && typeof v === "object" && "to" in (v as object) ? (v as { from: unknown; to: unknown }) : null;
                        return [
                          <dt key={`${k}t`} className="font-semibold text-muted">{FIELDS[k] ?? k}</dt>,
                          <dd key={`${k}d`} className="break-words">
                            {fv ? (<><span className="text-scrapped line-through">{show(fv.from)}</span> → <span className="text-run">{show(fv.to)}</span></>) : show(v)}
                          </dd>,
                        ];
                      })}
                    </dl>
                  </details>
                )}
              </li>,
            ];
          })}
        </ol>
      )}

      {rows.length === PAGE && (
        <Link href={href({ before: rows[rows.length - 1].id })} className="inline-block rounded-xl border border-line bg-surface px-4 py-2.5 font-semibold hover:border-sea-300">
          По-стари →
        </Link>
      )}
    </div>
  );
}
