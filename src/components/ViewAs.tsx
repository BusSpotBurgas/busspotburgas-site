"use client";

import { useSyncExternalStore } from "react";
import { VIEW_COOKIE, asView, type ViewAs } from "@/lib/view-as";

const read = () => asView(document.cookie.split("; ").find((c) => c.startsWith(`${VIEW_COOKIE}=`))?.split("=")[1]);
const never = () => () => {};

function setView(v: ViewAs | null, to: string) {
  document.cookie = `${VIEW_COOKIE}=${v ?? ""}; path=/; samesite=lax; max-age=${v ? 3600 : 0}`;
  location.assign(to); // цялата страница наново, за да не остане нищо от предишния изглед
}

/** Лентата най-горе, докато админът гледа като друг. */
export function ViewAsBar({ lang }: { lang: string }) {
  const view = useSyncExternalStore(never, read, () => null);
  if (!view) return null;
  const bg = lang !== "en";
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-[#0F1B26] px-4 py-2 text-sm text-white">
      <span className="min-w-0">
        👓 {view === "guest" ? (bg ? "Гледаш сайта като гост." : "You see the site as a guest.") : bg ? "Гледаш сайта като спотър. Каквото направиш, се записва от твоя профил." : "You see the site as a spotter. Anything you do is saved under your own profile."}
      </span>
      <button type="button" onClick={() => setView(null, `/${lang}/admin`)} className="min-h-11 rounded-xl bg-white px-4 font-semibold text-[#0F1B26]">
        {bg ? "Върни ме като админ" : "Back to admin"}
      </button>
    </div>
  );
}

/** Копчетата в админ панела. */
export function ViewAsButtons({ lang }: { lang: string }) {
  const bg = lang !== "en";
  const cls = "min-h-11 rounded-xl border border-line bg-canvas px-3 text-sm font-semibold hover:border-sea-300";
  return (
    <section className="rounded-card border border-line bg-surface p-5 shadow-card">
      <h2 className="font-display text-lg font-bold">👓 {bg ? "Виж сайта като друг" : "See the site as someone else"}</h2>
      <p className="mt-1 text-sm text-muted">{bg ? "Оставаш в профила си. Връщаш се от копчето най-горе, а след час става само." : "You stay signed in. Go back with the button at the top, or it ends by itself after an hour."}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setView("guest", `/${lang}`)} className={cls}>{bg ? "Като гост" : "As a guest"}</button>
        <button type="button" onClick={() => setView("spotter", `/${lang}`)} className={cls}>{bg ? "Като спотър" : "As a spotter"}</button>
      </div>
    </section>
  );
}
