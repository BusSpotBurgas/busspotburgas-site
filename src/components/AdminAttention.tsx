import Link from "next/link";
import { getPhotoMap } from "@/lib/photo-map";
import { sofiaDay } from "@/lib/photo-shared";
import { createAdminClient } from "@/lib/supabase/server";

type Item = { icon: string; label: string; n: number; href: string };

/**
 * „Нужда от внимание“ – всичко, което чака админа, на едно място (с бройки и връзки).
 * Викай САМО след проверка, че е админ с код (ползва секретния ключ).
 */
export async function AdminAttention({ lang, userId }: { lang: string; userId?: string }) {
  const bg = lang !== "en";
  // Една заявка за всички бройки (admin_counts) – 13 отделни бавеха панела
  const [{ data, error }, map, asks, looks, broken] = await Promise.all([
    createAdminClient().rpc("admin_counts", { p_user: userId ?? null }),
    getPhotoMap().then((m) => m.unplaced.length).catch(() => 0),
    createAdminClient().from("rating_requests").select("id", { count: "exact" }).eq("status", "open").limit(1).then((r) => r.count ?? 0),
    createAdminClient().from("photo_appeals").select("photo_id", { count: "exact" }).eq("status", "open").limit(1).then((r) => r.count ?? 0),
    createAdminClient().from("site_errors").select("hash").eq("day", sofiaDay()).limit(1000).then((r) => new Set((r.data ?? []).map((x) => x.hash)).size),
  ]);
  if (error || !data) {
    console.error("admin_counts", error?.message);
    return <p className="rounded-card border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">{bg ? "Бройките не се заредиха – презареди страницата." : "Could not load the counts – reload the page."}</p>;
  }
  const { photos, users, messages, claims, comments, videos, reports, ideas, descriptions, elections, chronicle, vreports, tasks } = data as Record<string, number>;
  const q = `/${lang}/admin/queue`;
  const items: Item[] = [
    { icon: "🗂", label: bg ? "Мои задачи" : "My tasks", n: tasks, href: `/${lang}/admin/tasks` },
    { icon: "📥", label: bg ? "Снимки за одобрение" : "Photos to review", n: photos, href: q },
    { icon: "👀", label: bg ? "Молби за втори поглед" : "Second look requests", n: looks, href: `${q}#appeals` },
    { icon: "👤", label: bg ? "Профили чакат одобрение" : "Profiles waiting", n: users, href: `/${lang}/admin/users` },
    { icon: "💬", label: bg ? "Непрочетени съобщения" : "Unread messages", n: messages, href: `/${lang}/admin/messages` },
    { icon: "⚖️", label: bg ? "Спорове за авторство" : "Authorship disputes", n: claims, href: q },
    { icon: "🗨️", label: bg ? "Коментари за одобрение" : "Comments to review", n: comments, href: q },
    { icon: "🎥", label: bg ? "Видеа за одобрение" : "Videos to review", n: videos, href: q },
    { icon: "🚩", label: bg ? "Сигнали" : "Reports", n: reports, href: q },
    { icon: "📝", label: bg ? "Описания на коли" : "Vehicle descriptions", n: descriptions, href: q },
    { icon: "🗳", label: bg ? "Гласувания за решаване" : "Votes to decide", n: elections, href: q },
    { icon: "⚠️", label: bg ? "Сигнали за грешни данни" : "Wrong data reports", n: vreports, href: `/${lang}/admin/vehicle-reports` },
    { icon: "👁", label: bg ? "Искания: кой е оценил" : "Requests: who rated", n: asks, href: `/${lang}/admin/ratings` },
    { icon: "🧯", label: bg ? "Различни грешки днес" : "Different errors today", n: broken, href: `/${lang}/admin/errors` },
    { icon: "📜", label: bg ? "Хроника на коли за одобрение" : "Chronicle entries to review", n: chronicle, href: `/${lang}/admin/chronicle` },
    { icon: "💡", label: bg ? "Нови идеи" : "New ideas", n: ideas, href: `/${lang}/admin/ideas` },
    { icon: "📍", label: bg ? "Снимки без място на картата" : "Photos without a map spot", n: map, href: `/${lang}/map` },
  ];
  const todo = items.filter((i) => i.n > 0);
  return (
    <section className="rounded-card border border-line bg-surface p-5 shadow-card">
      <h2 className="font-display text-lg font-bold">🔔 {bg ? "Нужда от внимание" : "Needs attention"}</h2>
      {todo.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{bg ? "Всичко е наред – нищо не чака. 🎉" : "All clear – nothing is waiting. 🎉"}</p>
      ) : (
        <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {todo.map((i) => (
            <li key={i.label}>
              <Link href={i.href} className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2.5 hover:border-sea-300 hover:bg-sea-50/50">
                <span className="text-sm font-medium">
                  {i.icon} {i.label}
                </span>
                <span className="num rounded-full bg-scrapped px-2.5 py-0.5 text-sm font-bold text-white">{i.n}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
