import Link from "next/link";
import type { CollectionItem, PendingItem } from "@/lib/collection";
import { publicPhotoUrl } from "@/lib/photo-shared";

/** Снимка с прекъсната рамка отвътре = чака одобрение */
const DASHED = "pointer-events-none absolute inset-1.5 rounded-lg border-2 border-dashed border-[#FFC857] print:hidden";

/** Колекцията на спотъра. Кола с чакаща снимка е с прекъсната рамка; ако още я няма в колекцията, е и по-бледа. */
export function CollectionGrid({ items, pending, models, lang }: { items: CollectionItem[]; pending: PendingItem[]; models: Record<string, string>; lang: string }) {
  const bg = lang !== "en";
  const waiting = new Map(pending.map((p) => [p.fleet, p]));
  const mine = new Set(items.map((i) => i.fleet));
  const all = [
    ...items.map((i) => ({ fleet: i.fleet, model: i.model, src: publicPhotoUrl(i.photo, "thumb") as string | null, count: i.count, waits: waiting.get(i.fleet)?.count ?? 0 })),
    ...pending.filter((p) => !mine.has(p.fleet)).map((p) => ({ fleet: p.fleet, model: p.model, src: p.preview, count: 0, waits: p.count })),
  ].sort((a, b) => a.fleet.length - b.fleet.length || a.fleet.localeCompare(b.fleet));

  return (
    <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 print:grid-cols-5 print:gap-2">
      {all.map((v) => {
        const only = v.count === 0; // още няма одобрена снимка
        return (
          <li key={v.fleet} className={`overflow-hidden rounded-xl border bg-surface print:break-inside-avoid ${only ? "border-dashed border-muted/60 print:hidden" : "border-line shadow-card print:shadow-none"}`}>
            <Link href={only ? `/${lang}/me/photos` : `/${lang}/bus/${v.fleet}`} className="block">
              <span className="relative block bg-canvas">
                {v.src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={v.src} alt="" loading="lazy" className={`aspect-video w-full object-cover ${only ? "opacity-60 grayscale" : ""}`} />
                ) : (
                  <span className="block aspect-video" />
                )}
                {v.waits > 0 && <span className={DASHED} />}
              </span>
              <span className="flex items-baseline justify-between gap-1 px-2.5 pt-1.5">
                <span className="num text-lg font-bold">{v.fleet}</span>
                {!only && <span className="text-xs text-muted">📷 {v.count}</span>}
              </span>
              {models[v.model] && <span className="block truncate px-2.5 text-[11px] text-muted">{models[v.model]}</span>}
              {v.waits > 0 && (
                <span className="block px-2.5 pt-0.5 text-xs font-semibold text-ink print:hidden">
                  ⏳ {only && v.waits === 1 ? (bg ? "Чака одобрение" : "Waiting for approval") : bg ? `${v.waits} ${v.waits === 1 ? "чака" : "чакат"} одобрение` : `${v.waits} waiting for approval`}
                </span>
              )}
              <span className="block h-2" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
