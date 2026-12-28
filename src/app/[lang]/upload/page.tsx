import type { Metadata } from "next";
import { getAds } from "@/lib/photos";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Uploader } from "@/components/Uploader";
import { can, requireUser } from "@/lib/auth";
import { getFleet } from "@/lib/fleet";
import { PLACE_NAMES, STREET_NAMES, getLinePlaces, getStops } from "@/lib/photo-map";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { fmt } from "@/lib/fmt";
import { banActive, isoNow, sofiaDay } from "@/lib/photo-shared";
import { getWatermark } from "@/lib/collect";
import { getMateOptions } from "@/lib/mates";
import { createSessionClient } from "@/lib/supabase/server";

export const metadata: Metadata = { robots: { index: false } };

export default async function UploadPage({ params, searchParams }: PageProps<"/[lang]/upload">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-2xl animate-pulse px-4 py-8" />}>
      <Upload lang={lang} searchParams={searchParams} />
    </Suspense>
  );
}

async function Upload({ lang, searchParams }: { lang: Locale; searchParams: PageProps<"/[lang]/upload">["searchParams"] }) {
  const user = await requireUser(lang, `/${lang}/upload`);
  const [t, fleet, sp, stops, ads, linePlaces] = await Promise.all([getDictionary(lang), getFleet(), searchParams, getStops(), getAds(), getLinePlaces().catch(() => ({}))]);
  if (!can(user, "upload")) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-5xl" aria-hidden="true">🔒</p>
        <p className="mt-4 text-muted">{t.members.noPerm}</p>
      </div>
    );
  }
  if (!user.emailConfirmed || user.profile.onboarding_step !== "done") {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-muted">{user.emailConfirmed ? t.upload.needLogin : t.upload.needConfirm}</p>
        <Link href={`/${lang}/me`} className="mt-4 inline-block font-semibold text-sea-600 hover:underline">
          {t.me.title} →
        </Link>
      </div>
    );
  }
  // Временно спрян от админ? (отделна заявка – ако колоната още я няма, просто се пропуска)
  const { data: ban } = await (await createSessionClient()).from("profiles").select("upload_banned_until").eq("id", user.id).maybeSingle();
  const bannedUntil = (ban as { upload_banned_until?: string | null } | null)?.upload_banned_until ?? null;
  if (bannedUntil && banActive(bannedUntil)) {
    const until =
      bannedUntil === "infinity"
        ? t.upload.bannedForever
        : fmt(t.upload.bannedUntil, { date: new Date(bannedUntil).toLocaleString(lang === "bg" ? "bg-BG" : "en-GB", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Sofia" }) });
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-muted">{fmt(t.upload.banned, { until })}</p>
        <Link href={`/${lang}/messages`} className="mt-4 inline-block font-semibold text-sea-600 hover:underline">
          ✉️ {t.upload.bannedContact} →
        </Link>
      </div>
    );
  }
  const models = new Map(fleet.models.map((m) => [m.id, m.name.replace("Solaris Urbino III", "Urbino")]));
  // Умен избор: моите титуляри, коли със заявка за снимка, коли без снимка; активни предизвикателства; спряно качване
  const sdb = await createSessionClient();
  const nowIso = isoNow();
  const today = sofiaDay();
  const [mineQ, reqQ, chQ, pauseQ, watermark, mates] = await Promise.all([
    sdb.from("vehicle_holders").select("vehicles(fleet_number)").eq("user_id", user.id),
    sdb.from("photo_requests").select("user_id,vehicles(fleet_number)").eq("status", "open"),
    sdb.from("challenges").select("id,title,kind,param,target,points,starts_on,ends_on").lte("starts_on", today).gte("ends_on", today).order("ends_on"),
    sdb.from("site_notices").select("ends_at").eq("block_uploads", true).lte("starts_at", nowIso).gt("ends_at", nowIso).limit(1),
    getWatermark(user.id).catch(() => undefined),
    getMateOptions().catch(() => []),
  ]);
  const mine = new Set(((mineQ.data ?? []) as unknown as { vehicles: { fleet_number: string } | null }[]).map((h) => h.vehicles?.fleet_number));
  const requested = new Set(
    ((reqQ.data ?? []) as unknown as { user_id: string | null; vehicles: { fleet_number: string } | null }[]).filter((r) => r.user_id !== user.id).map((r) => r.vehicles?.fleet_number)
  );
  const vehicles = fleet.vehicles.map((v) => ({
    fleet_number: v.fleet_number,
    model: models.get(v.model_id) ?? "",
    model_id: v.model_id,
    photos: v.photos,
    mine: mine.has(v.fleet_number),
    request: requested.has(v.fleet_number),
  }));
  const challenges = ((chQ.data ?? []) as { id: number; title: string; kind: string; param: string | null; target: number; points: number }[]).map((c) => ({
    id: c.id,
    title: c.title,
    kind: c.kind,
    param: c.param,
    target: c.target,
    points: c.points,
  }));
  const pausedUntil = (pauseQ.data?.[0]?.ends_at as string | undefined) ?? null;
  const pre = typeof sp.bus === "string" && vehicles.some((v) => v.fleet_number === sp.bus) ? sp.bus : undefined;
  // 🎆 от 30 декември до 2 януари: кой ще качи първата снимка на новата година
  const newYear = today.slice(5) >= "12-30" ? Number(today.slice(0, 4)) + 1 : today.slice(5) <= "01-02" ? Number(today.slice(0, 4)) : null;
  return (
    <>
    {newYear && (
      <p className="mx-auto mt-6 max-w-2xl px-4">
        <span className="block rounded-xl border border-line bg-surface p-3 text-sm shadow-card">🎆 {fmt(t.upload.firstPhoto, { year: newYear })}</span>
      </p>
    )}
    <Uploader
      t={{ upload: t.upload, kinds: t.kinds }}
      lang={lang}
      uid={user.id}
      authorName={user.profile.display_name ?? "spotter"}
      isAdmin={user.profile.role === "admin" && user.aal === "aal2"}
      vehicles={vehicles}
      initialFleet={pre}
      stops={stops.map((s) => s.name).sort((a, b) => a.localeCompare(b, "bg"))}
      streets={[...STREET_NAMES, ...PLACE_NAMES]}
      linePlaces={linePlaces}
      ads={ads}
      challenges={challenges}
      pausedUntil={pausedUntil}
      watermarkOpts={watermark}
      spotters={mates.filter((m) => m.id !== user.id)}
    />
    </>
  );
}
