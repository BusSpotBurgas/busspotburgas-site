import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { TrashButtons } from "@/components/TrashItem";
import { requireUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { getTrash, type TrashRow } from "@/lib/photos";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function TrashPage({ params }: PageProps<"/[lang]/admin/trash">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-3xl animate-pulse px-4 py-8" />}>
      <Load lang={lang} />
    </Suspense>
  );
}

async function Load({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/admin/trash`);
  const t = await getDictionary(lang);
  if (user.profile.role !== "admin" || user.aal !== "aal2") return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  const rows = await getTrash();
  return <Trash lang={lang} title={t.admin.title} rows={rows} reasons={t.reasons} now={new Date().toISOString()} />;
}

function Trash({ lang, title, rows, reasons, now }: { lang: string; title: string; rows: TrashRow[] | null; reasons: Record<string, string>; now: string }) {
  const left = (iso: string) => Math.max(0, 30 - Math.floor((Date.parse(now) - Date.parse(iso)) / 864e5));
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-sea-600 hover:underline">← {title}</Link>
      <h1 className="font-display text-3xl font-extrabold">🗑 Кошче</h1>
      <p className="text-muted">Снимките, изтрити от админ, стоят тук 30 дни. Върнатата снимка си идва с точките, харесванията и коментарите.</p>
      {!rows ? (
        <p className="rounded-card border border-line bg-surface p-5 text-sm">Кошчето не се зареди. Презареди страницата.</p>
      ) : rows.length === 0 ? (
        <p className="rounded-card border border-line bg-surface p-6 text-center text-muted">Кошчето е празно.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} className="overflow-hidden rounded-card border border-line bg-surface shadow-card sm:flex">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={r.preview} alt={`Снимка на ${r.fleet}`} className="aspect-video w-full bg-canvas object-cover sm:w-56" />
              <div className="min-w-0 flex-1 space-y-2 p-4 text-sm">
                <p><b className="num text-lg">{r.fleet}</b> · линия {r.line} · {r.author}</p>
                <p className="break-words text-muted">
                  Изтрита от {r.by ?? "админ"} на {new Date(r.deleted_at).toLocaleDateString("bg-BG", { timeZone: "Europe/Sofia" })} Причина: {reasons[r.reason] ?? r.reason}{r.note && ` – ${r.note}`}
                </p>
                <p className={left(r.deleted_at) <= 3 ? "font-semibold text-scrapped" : "text-muted"}>{left(r.deleted_at) === 0 ? "Изчезва днес" : left(r.deleted_at) === 1 ? "Остава 1 ден" : `Остават ${left(r.deleted_at)} дни`}</p>
                <TrashButtons id={r.id} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
