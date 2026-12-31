"use client";

import { useEffect } from "react";

const CLOSED_HEADER = "x-site-closed";

/** Затворен ли е сайтът за МЕН? Пита входа (proxy.ts), който знае кой е админ. null = няма връзка. */
export async function closedForMe(): Promise<boolean | null> {
  try {
    const r = await fetch(location.href, { method: "HEAD", cache: "no-store" });
    return r.headers.get(CLOSED_HEADER) === "1";
  } catch {
    return null;
  }
}

/** На затворения екран: щом сайтът се отвори, страницата се зарежда сама. */
export function ClosedWatch() {
  useEffect(() => {
    const check = async () => {
      if (document.visibilityState === "visible" && (await closedForMe()) === false) location.reload();
    };
    const id = setInterval(check, 60000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return null;
}

export function ClosedText({ n, lang }: { n: { title: string; body: string | null; ends_at: string }; lang: string }) {
  const en = lang === "en";
  const when = new Date(n.ends_at).toLocaleString(en ? "en-GB" : "bg-BG", { timeZone: "Europe/Sofia", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  return (
    <>
      <h1 className="font-display text-2xl leading-tight">{n.title}</h1>
      {n.body && <p className="mt-3 whitespace-pre-line text-muted">{n.body}</p>}
      <p className="mt-6 rounded-card border border-line bg-canvas px-4 py-3">
        <span className="block text-sm text-muted">{en ? "We open again" : "Отваряме отново"}</span>
        <b className="block text-lg">{when}</b>
      </p>
      <p className="mt-3 text-sm text-muted">{en ? "Your photos, points and daily streak are safe." : "Снимките, точките и поредните ти дни са запазени."}</p>
    </>
  );
}
