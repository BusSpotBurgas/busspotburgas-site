import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { allRows } from "@/lib/all-rows";
import { requireUser } from "@/lib/auth";
import { ACTIVE_STATUSES } from "@/lib/fleet";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { listAllFiles } from "@/lib/photo-store";
import { createAdminClient } from "@/lib/supabase/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminCheckPage({ params }: PageProps<"/[lang]/admin/check">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-4xl animate-pulse px-4 py-8" />}>
      <Check lang={lang} />
    </Suspense>
  );
}

type V = {
  id: number;
  fleet_number: string;
  model_id: string;
  status: string;
  reg_number: string | null;
  garage: string | null;
  built_year: number | null;
  in_service_since: string | null;
  length_m: number | null;
  doors: number | null;
  seats: number | null;
  fuel: string | null;
  is_historic: boolean;
};
type P = { id: string; user_id: string | null; status: string; width: number | null; height: number | null; dhash: string | null; created_at: string; vehicles: { fleet_number: string } | null };

function Box({ title, n, children, ok }: { title: string; n: number; children?: ReactNode; ok: string }) {
  return (
    <section className="rounded-card border border-line bg-surface p-5 shadow-card">
      <h2 className="font-display text-lg font-bold">
        {title} <span className={n ? "text-red-600" : "text-green-700"}>({n})</span>
      </h2>
      {n === 0 ? <p className="mt-1 text-sm text-green-700">✅ {ok}</p> : <div className="mt-3">{children}</div>}
    </section>
  );
}

async function Check({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/admin/check`);
  const t = await getDictionary(lang);
  if (user.profile.role !== "admin" || user.aal !== "aal2") {
    return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  }
  const bg = lang !== "en";
  const db = createAdminClient();
  const [{ data: vRows }, { data: mRows }] = await Promise.all([
    db.from("vehicles").select("id,fleet_number,model_id,status,reg_number,garage,built_year,in_service_since,length_m,doors,seats,fuel,is_historic").order("fleet_number").limit(5000),
    db.from("models").select("id,name,since").order("sort_order"),
  ]);
  const vehicles = (vRows ?? []) as V[];
  const models = (mRows ?? []) as { id: string; name: string; since: string | null }[];
  const modelIds = new Set(models.map((m) => m.id));

  // ── Коли с липсващи данни (само колите в движение) ──
  const F: [keyof V, string][] = [
    ["built_year", bg ? "година" : "year"],
    ["reg_number", bg ? "рег. номер" : "reg. no."],
    ["garage", bg ? "гараж" : "garage"],
    ["in_service_since", bg ? "в движение от" : "in service since"],
    ["length_m", bg ? "дължина" : "length"],
    ["doors", bg ? "врати" : "doors"],
    ["seats", bg ? "места" : "seats"],
    ["fuel", bg ? "гориво" : "fuel"],
  ];
  const active = vehicles.filter((v) => !v.is_historic && (ACTIVE_STATUSES as string[]).includes(v.status));
  const empty = (v: V, k: keyof V) => v[k] === null || v[k] === "";
  // Поле, празно за ВСИЧКИ коли = още не е попълвано → един ред, не стотици
  const never = F.filter(([k]) => active.length > 0 && active.every((v) => empty(v, k)));
  const partial = F.filter((f) => !never.includes(f));
  const gaps = active
    .map((v) => ({ v, miss: [...(modelIds.has(v.model_id) ? [] : [bg ? "модел" : "model"]), ...partial.filter(([k]) => empty(v, k)).map(([, l]) => l)] }))
    .filter((x) => x.miss.length);
  const perField = partial.map(([k, l]) => ({ l, n: active.filter((v) => empty(v, k)).length })).filter((x) => x.n);
  const usedModels = new Set(vehicles.map((v) => v.model_id));
  const emptyModels = models.filter((m) => !usedModels.has(m.id));

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-sea-600 hover:underline">
        ← {t.admin.title}
      </Link>
      <h1 className="font-display text-3xl font-extrabold">🩺 {bg ? "Проверка на колите и снимките" : "Vehicle & photo check"}</h1>
      <p className="text-muted">
        {bg
          ? `Проверени ${active.length} коли в движение, ${models.length} модела и всички снимки. Нищо не се променя оттук – само показва какво да се оправи.`
          : `Checked ${active.length} active vehicles, ${models.length} models and all photos. Nothing is changed here – it only shows what to fix.`}
      </p>

      {never.length > 0 && (
        <section className="rounded-card border border-amber-300 bg-amber-50 p-5 text-sm">
          <h2 className="font-display text-lg font-bold">📋 {bg ? "Данни, които още не са попълвани за нито една кола" : "Data not filled in for any vehicle yet"}</h2>
          <p className="mt-2 flex flex-wrap gap-2">
            {never.map(([, l]) => (
              <span key={l} className="rounded-full bg-white px-3 py-1 font-semibold">
                {l}
              </span>
            ))}
          </p>
          <p className="mt-2 text-muted">{bg ? "Затова на страниците на колите тези редове са празни. Попълват се от Автопарк (админ)." : "That is why these rows are empty on vehicle pages. Fill them in Fleet (admin)."}</p>
        </section>
      )}

      <Box title={bg ? "🚌 Коли с липсващи данни" : "🚌 Vehicles with missing data"} n={gaps.length} ok={bg ? "Всички коли имат пълни данни." : "All vehicles have full data."}>
        {perField.length > 0 && (
          <p className="mb-3 flex flex-wrap gap-2 text-xs">
            {perField.map((x) => (
              <span key={x.l} className="rounded-full bg-canvas px-2 py-1">
                {bg ? "без" : "no"} {x.l}: <b>{x.n}</b>
              </span>
            ))}
          </p>
        )}
        <ul className="max-h-[28rem] space-y-1 overflow-y-auto text-sm">
          {gaps.map(({ v, miss }) => (
            <li key={v.id} className="flex flex-wrap items-center gap-2 border-b border-line py-1">
              <Link href={`/${lang}/bus/${v.fleet_number}`} className="num w-14 font-bold text-sea-600 hover:underline">
                {v.fleet_number}
              </Link>
              {miss.map((m) => (
                <span key={m} className="rounded bg-red-50 px-1.5 py-0.5 text-xs text-red-700">
                  {m}
                </span>
              ))}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">
          {bg ? "Оправя се от" : "Fix it in"}{" "}
          <Link href={`/${lang}/admin/fleet`} className="font-semibold text-sea-600 hover:underline">
            🚌 {t.nav.fleet} ({bg ? "админ" : "admin"})
          </Link>
        </p>
      </Box>

      <Box title={bg ? "🏷 Модели без нито една кола" : "🏷 Models with no vehicles"} n={emptyModels.length} ok={bg ? "Всеки модел има коли." : "Every model has vehicles."}>
        <ul className="flex flex-wrap gap-2 text-sm">
          {emptyModels.map((m) => (
            <li key={m.id} className="rounded-full bg-canvas px-3 py-1">
              {m.name} <span className="text-muted">({m.id})</span>
            </li>
          ))}
        </ul>
      </Box>

      <Suspense fallback={<div className="h-40 animate-pulse rounded-card bg-surface" />}>
        <PhotoCheck lang={lang} />
      </Suspense>
    </div>
  );
}

const mb = (b: number) => `${(b / 1048576).toFixed(1)} MB`;

async function PhotoCheck({ lang }: { lang: Locale }) {
  const bg = lang !== "en";
  const db = createAdminClient();
  const rows = await allRows<P>((a, b) => db.from("photos").select("id,user_id,status,width,height,dhash,created_at,vehicles(fleet_number)").order("id").range(a, b));
  const { data: trashed } = await db.from("photo_trash").select("photo_id").limit(1000); // чакат в кошчето – файловете им са нужни
  let files: Awaited<ReturnType<typeof listAllFiles>> = null;
  let listError = false;
  try {
    files = await listAllFiles();
  } catch {
    listError = true;
  }

  const noMeta = rows.filter((p) => p.status !== "rejected" && (!p.width || !p.height || !p.dhash));
  const broken: { p: P; miss: string[] }[] = [];
  let orphanN = 0;
  let orphanBytes = 0;
  if (files) {
    const SMALL = 1024; // по-малко от 1 KB = повреден файл
    const bad = (m: Map<string, number>, k: string) => !m.has(k) || (m.get(k) ?? 0) < SMALL;
    for (const p of rows) {
      const miss: string[] = [];
      if (p.status === "approved") {
        if (bad(files.pub, `${p.id}/display`)) miss.push(bg ? "голяма снимка" : "display");
        if (bad(files.pub, `${p.id}/thumb`)) miss.push(bg ? "малка снимка" : "thumbnail");
      }
      if (p.status !== "rejected" && p.user_id && bad(files.priv, `${p.user_id}/${p.id}/original`)) miss.push(bg ? "оригинал" : "original");
      if (p.status === "pending" && p.user_id && bad(files.priv, `${p.user_id}/${p.id}/display`)) miss.push(bg ? "преглед" : "preview");
      if (miss.length) broken.push({ p, miss });
    }
    // Файлове без снимка в базата (заемат място напразно)
    const live = new Set([...rows.filter((p) => p.status !== "rejected").map((p) => p.id), ...(trashed ?? []).map((x) => x.photo_id as string)]);
    const approved = new Set(rows.filter((p) => p.status === "approved").map((p) => p.id));
    for (const [k, size] of files.pub) {
      if (approved.has(k.split("/")[0])) continue;
      orphanN++;
      orphanBytes += size;
    }
    for (const [k, size] of files.priv) {
      if (live.has(k.split("/")[1] ?? "")) continue;
      orphanN++;
      orphanBytes += size;
    }
  }

  return (
    <>
      {listError || !files ? (
        <section className="rounded-card border border-line bg-surface p-5 text-sm text-muted shadow-card">
          {listError ? (bg ? "⚠️ Не успях да прочета файловете в хранилището (R2). Опитай пак по-късно." : "⚠️ Could not read the storage (R2). Try again later.") : bg ? "Файловете не са в R2 – проверката на файловете не работи." : "Files are not on R2 – file check unavailable."}
        </section>
      ) : (
        <Box title={bg ? "🖼 Счупени снимки (липсващ или повреден файл)" : "🖼 Broken photos (missing or damaged file)"} n={broken.length} ok={bg ? `Всички ${rows.length} снимки имат файловете си.` : `All ${rows.length} photos have their files.`}>
          <ul className="space-y-1 text-sm">
            {broken.map(({ p, miss }) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 border-b border-line py-1">
                <Link href={p.status === "approved" ? `/${lang}/photo/${p.id}` : `/${lang}/admin/queue`} className="font-semibold text-sea-600 hover:underline">
                  {p.vehicles?.fleet_number ?? "?"} · {p.status === "approved" ? (bg ? "одобрена" : "approved") : bg ? "чака" : "pending"}
                </Link>
                {miss.map((m) => (
                  <span key={m} className="rounded bg-red-50 px-1.5 py-0.5 text-xs text-red-700">
                    {bg ? "липсва" : "missing"} {m}
                  </span>
                ))}
                <span className="text-xs text-muted">{new Date(p.created_at).toLocaleDateString(bg ? "bg-BG" : "en-GB")}</span>
              </li>
            ))}
          </ul>
        </Box>
      )}

      <Box title={bg ? "📐 Снимки без размер или отпечатък" : "📐 Photos without size or fingerprint"} n={noMeta.length} ok={bg ? "Всички снимки имат размер и отпечатък (за търсене на подобни)." : "All photos have size and fingerprint."}>
        <p className="mb-2 text-xs text-muted">{bg ? "Без отпечатък сайтът не може да познае, ако някой качи същата снимка пак." : "Without a fingerprint the site cannot detect re-uploads."}</p>
        <ul className="flex flex-wrap gap-2 text-sm">
          {noMeta.slice(0, 100).map((p) => (
            <li key={p.id}>
              <Link href={`/${lang}/photo/${p.id}`} className="rounded-full bg-canvas px-3 py-1 hover:underline">
                {p.vehicles?.fleet_number ?? "?"}
              </Link>
            </li>
          ))}
        </ul>
      </Box>

      {files && (
        <section className="rounded-card border border-line bg-surface p-5 text-sm shadow-card">
          <h2 className="font-display text-lg font-bold">🗑 {bg ? "Излишни файлове в хранилището" : "Leftover files in storage"}</h2>
          <p className="mt-1">
            {orphanN === 0
              ? bg
                ? "✅ Няма излишни файлове."
                : "✅ No leftover files."
              : bg
                ? `${orphanN} файла (${mb(orphanBytes)}) нямат снимка в базата – останали са от изтрити или отказани снимки. Не пречат, само заемат място.`
                : `${orphanN} files (${mb(orphanBytes)}) have no photo in the database – leftovers from deleted or rejected photos. Harmless, they only take space.`}
          </p>
          <p className="mt-1 text-xs text-muted">
            {bg ? "Общо" : "Total"}: {files.pub.size + files.priv.size} {bg ? "файла" : "files"}, {mb([...files.pub.values(), ...files.priv.values()].reduce((a, b) => a + b, 0))}
          </p>
        </section>
      )}
    </>
  );
}
