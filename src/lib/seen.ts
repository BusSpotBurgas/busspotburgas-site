// „На линия“ / „Видян преди…“ – от кога е последното посещение на спотъра.
export const ONLINE_MS = 5 * 60 * 1000;

export function seenInfo(iso: string | null | undefined, lang: string): { online: boolean; label: string } | null {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  const bg = lang !== "en";
  if (ms < ONLINE_MS) return { online: true, label: bg ? "На линия" : "Online" };
  const min = Math.floor(ms / 60000);
  const h = Math.floor(min / 60);
  const d = Math.floor(h / 24);
  const ago = d >= 1 ? (bg ? `${d} ${d === 1 ? "ден" : "дни"}` : `${d} day${d === 1 ? "" : "s"}`) : h >= 1 ? (bg ? `${h} ч` : `${h} h`) : bg ? `${min} мин` : `${min} min`;
  if (d > 60) return { online: false, label: bg ? "Видян отдавна" : "Seen long ago" };
  return { online: false, label: bg ? `Видян преди ${ago}` : `Seen ${ago} ago` };
}

/** По-късното от две времена (идват в различен запис, затова не се сравняват като текст). */
export function laterOf(a?: string | null, b?: string | null): string | null {
  if (!a || !b) return a || b || null;
  return Date.parse(a) >= Date.parse(b) ? a : b;
}
