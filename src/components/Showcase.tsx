import { PHOTO_COLS, type PhotoRow } from "@/lib/photo-shared";
import { createPublicClient } from "@/lib/supabase/server";
import { PhotoCard } from "./PhotoCard";

/** 📌 Витрина: до 3 закачени снимки най-отгоре в профила */
export async function Showcase({ ids, lang, former, mine = false }: { ids: string[]; lang: string; former: string; mine?: boolean }) {
  const bg = lang !== "en";
  if (!ids.length) {
    return mine ? (
      <p className="rounded-card border border-dashed border-amber-300 bg-amber-50/50 p-4 text-sm text-amber-900">
        📌 {bg ? "Витрина: отвори твоя снимка и натисни „📌 Закачи в профила“ – до 3 любими снимки ще стоят тук най-отгоре." : "Showcase: open one of your photos and press “Pin to profile” – up to 3."}
      </p>
    ) : null;
  }
  const { data } = await createPublicClient().from("photos").select(PHOTO_COLS).in("id", ids).eq("status", "approved");
  const rows = ((data ?? []) as unknown as PhotoRow[]).sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  if (!rows.length) return null;
  return (
    <section className="rounded-card border border-amber-200 bg-gradient-to-br from-amber-50 to-surface p-4 shadow-card">
      <h2 className="mb-3 font-display text-lg font-bold">📌 {bg ? "Витрина" : "Showcase"}</h2>
      <div className={`grid gap-3 ${rows.length === 1 ? "sm:grid-cols-1" : rows.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>
        {rows.map((p) => (
          <PhotoCard key={p.id} p={p} lang={lang} former={former} />
        ))}
      </div>
    </section>
  );
}
