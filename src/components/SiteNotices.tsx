"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

// Съобщенията, които админът пуска от „Админ → Съобщения за сайта“.
// Проверява на всяка минута, така че излизат и при вече отворен сайт.
export type Notice = {
  id: number;
  kind: "maintenance" | "info" | "popup";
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
      // Прозорец: първо обновяване, после „popup“; веднъж на човек (popup) или на посещение (обновяване)
      const next = active.find((n) => {
        if (n.kind === "info") return false;
        const store = n.kind === "popup" ? localStorage : sessionStorage;
        return store.getItem(seenKey(n)) !== "1";
      });
      setModal((m) => m ?? next ?? null);
    };
    const first = setTimeout(load, 600);
    const id = setInterval(load, 60000);
    document.addEventListener("visibilitychange", load);
    return () => {
      stop = true;
      clearTimeout(first);
      clearInterval(id);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);

  const href = (u: string | null) => (u ? (u.startsWith("/") ? `/${lang}${u}` : u) : null);
  const close = () => {
    if (modal) (modal.kind === "popup" ? localStorage : sessionStorage).setItem(seenKey(modal), "1");
    setModal(null);
  };
  const until = (iso: string) => new Date(iso).toLocaleTimeString(lang === "en" ? "en-GB" : "bg-BG", { timeZone: "Europe/Sofia", hour: "2-digit", minute: "2-digit" });
  const bars = list.filter((n) => n.kind !== "popup");
  const showModal = modal && !(modal.link_url && pathname.endsWith(modal.link_url));

  return (
    <>
      {bars.map((n) => (
        <div
          key={n.id}
          className={`sticky top-16 z-30 border-b px-4 py-2 text-center text-sm font-semibold print:hidden ${
            n.kind === "maintenance" ? "border-amber-300 bg-amber-100 text-amber-900" : "border-sea-200 bg-sea-50 text-sea-800"
          }`}
        >
          {n.title}
          {n.body ? ` · ${n.body}` : ""}
          {n.block_uploads && ` · ${lang === "en" ? "Uploads paused until" : "Качването е спряно до"} ${until(n.ends_at)}`}
          {href(n.link_url) && (
            <Link href={href(n.link_url)!} className="ml-2 underline">
              {n.link_label || (lang === "en" ? "More" : "Виж")}
            </Link>
          )}
        </div>
      ))}
      {showModal && modal && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/40 p-4 print:hidden" role="dialog" aria-modal="true" onClick={close}>
          <div className="w-full max-w-sm overflow-hidden rounded-card bg-surface text-center shadow-lift" onClick={(e) => e.stopPropagation()}>
            <div className={`px-6 py-5 text-white ${modal.kind === "maintenance" ? "bg-gradient-to-r from-amber-500 to-orange-600" : "bg-gradient-to-r from-sea-500 to-sea-700"}`}>
              <h2 className="font-display text-xl font-extrabold">{modal.title}</h2>
            </div>
            <div className="p-6">
              {modal.body && <p className="whitespace-pre-line text-sm">{modal.body}</p>}
              {modal.block_uploads && (
                <p className="mt-2 text-sm font-semibold text-amber-800">
                  🚫 {lang === "en" ? "Photo uploads are paused until" : "Качването на снимки е спряно до"} {until(modal.ends_at)}
                </p>
              )}
              {href(modal.link_url) && (
                <Link href={href(modal.link_url)!} onClick={close} className="mt-4 block w-full rounded-xl bg-sea-500 px-4 py-2.5 font-semibold text-white hover:bg-sea-600">
                  {modal.link_label || (lang === "en" ? "Open →" : "Виж →")}
                </Link>
              )}
              <button type="button" onClick={close} className={`mt-2 w-full rounded-xl px-4 py-2 text-sm font-semibold ${href(modal.link_url) ? "text-muted hover:bg-canvas" : "bg-sea-500 text-white hover:bg-sea-600"}`}>
                {href(modal.link_url) ? (lang === "en" ? "Later" : "По-късно") : lang === "en" ? "Got it" : "Разбрах"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
