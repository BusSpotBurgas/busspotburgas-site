"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { closedForMe } from "./ClosedSite";

// Съобщенията, които админът пуска от „Админ → Съобщения за сайта“.
// Проверява на всяка минута, така че излизат и при вече отворен сайт.
export type Notice = {
  id: number;
  kind: "maintenance" | "info" | "popup" | "closed";
  title: string;
  body: string | null;
  link_url: string | null;
  link_label: string | null;
  starts_at: string;
  ends_at: string;
  block_uploads: boolean;
};

const seenKey = (n: Notice) => `notice-${n.id}`;

export function SiteNotices({ lang }: { lang: string }) {
  const pathname = usePathname();
  const [list, setList] = useState<Notice[]>([]);
  const [modal, setModal] = useState<Notice | null>(null);

  useEffect(() => {
    let stop = false;
    const load = async () => {
      if (document.visibilityState !== "visible") return;
      const now = new Date().toISOString();
      const { createClient } = await import("@/lib/supabase/client");
      const { data } = await createClient()
        .from("site_notices")
        .select("id,kind,title,body,link_url,link_label,starts_at,ends_at,block_uploads")
        .lte("starts_at", now)
        .gt("ends_at", now)
        .order("starts_at", { ascending: false })
        .limit(5);
      if (stop) return;
      const active = (data ?? []) as Notice[];
      setList(active);
      // 🔒 току-що затвориха сайта, докато човекът е вътре → показва се затвореният екран (админите остават)
      if (active.some((n) => n.kind === "closed") && !document.querySelector(".site-closed") && (await closedForMe())) return location.reload();
      // Прозорец: първо обновяване, после „popup“; веднъж на човек (popup) или на посещение (обновяване)
      const next = active.find((n) => {
        if (n.kind === "info" || n.kind === "closed") return false;
        const store = n.kind === "popup" ? localStorage : sessionStorage;
        return store.getItem(seenKey(n)) !== "1";
      });
      setModal((m) => m ?? next ?? null);
    };
    const first = setTimeout(load, 1500);
    const id = setInterval(load, 60000);
    document.addEventListener("visibilitychange", load);
    return () => {
      stop = true;
      clearTimeout(first);
      clearInterval(id);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);

  const close = () => {
    if (modal) (modal.kind === "popup" ? localStorage : sessionStorage).setItem(seenKey(modal), "1");
    setModal(null);
  };
  const bars = list.filter((n) => n.kind !== "popup");
  const showModal = modal && !(modal.link_url && pathname.endsWith(modal.link_url));

  return (
    <>
      {bars.map((n) => (
        <NoticeBar key={n.id} n={n} lang={lang} />
      ))}
      {showModal && modal && <NoticeModal n={modal} lang={lang} onClose={close} />}
    </>
  );
}

const href = (u: string | null, lang: string) => (u ? (u.startsWith("/") ? `/${lang}${u}` : u) : null);
const timeOf = (iso: string, lang: string) => new Date(iso).toLocaleTimeString(lang === "en" ? "en-GB" : "bg-BG", { timeZone: "Europe/Sofia", hour: "2-digit", minute: "2-digit" });

/** Лентата горе (обновяване / съобщение). inline = за прегледа в админ панела. */
export function NoticeBar({ n, lang, inline = false }: { n: Pick<Notice, "kind" | "title" | "body" | "link_url" | "link_label" | "ends_at" | "block_uploads">; lang: string; inline?: boolean }) {
  const h = href(n.link_url, lang);
  return (
    <div
      className={`${inline ? "" : "sticky top-16 z-30 "}border-b px-4 py-2 text-center text-sm font-semibold print:hidden ${
        n.kind === "maintenance" ? "border-amber-300 bg-amber-100 text-amber-900" : "border-sea-200 bg-sea-50 text-sea-800"
      }`}
    >
      {n.kind === "closed" ? `🔒 ${lang === "en" ? "The site is closed for everyone but admins until" : "Сайтът е затворен за всички без админите до"} ${new Date(n.ends_at).toLocaleString(lang === "en" ? "en-GB" : "bg-BG", { timeZone: "Europe/Sofia", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}` : n.title}
      {n.kind !== "closed" && n.body ? ` · ${n.body}` : ""}
      {n.kind !== "closed" && n.block_uploads && ` · ${lang === "en" ? "Uploads paused until" : "Качването е спряно до"} ${timeOf(n.ends_at, lang)}`}
      {h &&
        (inline ? (
          <span className="ml-2 underline">{n.link_label || (lang === "en" ? "More" : "Виж")}</span>
        ) : (
          <Link href={h} className="ml-2 underline">
            {n.link_label || (lang === "en" ? "More" : "Виж")}
          </Link>
        ))}
    </div>
  );
}

/** Прозорецът в средата. inline = за прегледа (не покрива целия екран). */
export function NoticeModal({
  n,
  lang,
  onClose,
  inline = false,
}: {
  n: Pick<Notice, "kind" | "title" | "body" | "link_url" | "link_label" | "ends_at" | "block_uploads">;
  lang: string;
  onClose?: () => void;
  inline?: boolean;
}) {
  const h = href(n.link_url, lang);
  return (
    <div className={`${inline ? "absolute" : "fixed"} inset-0 z-[60] grid place-items-center bg-black/40 p-4 print:hidden`} role={inline ? undefined : "dialog"} aria-modal={inline ? undefined : true} onClick={onClose}>
      <div className="w-full max-w-sm overflow-hidden rounded-card bg-surface text-center shadow-lift" onClick={(e) => e.stopPropagation()}>
        <div className={`border-t-8 px-6 pt-6 ${n.kind === "maintenance" ? "border-[#E8A72B]" : "border-sea-500"}`}>
          <h2 className="font-display text-2xl leading-tight">{n.title}</h2>
        </div>
        <div className="p-6 pt-3">
          {n.body && <p className="whitespace-pre-line text-sm">{n.body}</p>}
          {n.block_uploads && (
            <p className="notice-warn mt-2 text-sm font-semibold text-amber-800">
              🚫 {lang === "en" ? "Photo uploads are paused until" : "Качването на снимки е спряно до"} {timeOf(n.ends_at, lang)}
            </p>
          )}
          {h &&
            (inline ? (
              <span className="mt-4 block w-full rounded-xl bg-sea-500 px-4 py-2.5 font-semibold text-white">{n.link_label || (lang === "en" ? "Open →" : "Виж →")}</span>
            ) : (
              <Link href={h} onClick={onClose} className="mt-4 block w-full rounded-xl bg-sea-500 px-4 py-2.5 font-semibold text-white hover:bg-sea-600">
                {n.link_label || (lang === "en" ? "Open →" : "Виж →")}
              </Link>
            ))}
          <button type="button" onClick={onClose} className={`mt-2 w-full rounded-xl px-4 py-2 text-sm font-semibold ${h ? "text-muted hover:bg-canvas" : "bg-sea-500 text-white hover:bg-sea-600"}`}>
            {h ? (lang === "en" ? "Later" : "По-късно") : lang === "en" ? "Got it" : "Разбрах"}
          </button>
        </div>
      </div>
    </div>
  );
}
