import Link from "next/link";
import { getPhotoMap } from "@/lib/photo-map";
import { createAdminClient } from "@/lib/supabase/server";

type Item = { icon: string; label: string; n: number; href: string };

/**
 * „Нужда от внимание“ – всичко, което чака админа, на едно място (с бройки и връзки).
 * Викай САМО след проверка, че е админ с код (ползва секретния ключ).
 */
export async function AdminAttention({ lang, userId }: { lang: string; userId?: string }) {
  const db = createAdminClient();
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const head = { count: "exact" as const, head: true };
  const bg = lang !== "en";
  const [photos, users, messages, claims, comments, videos, reports, ideas, descriptions, elections, map, chronicle, vreports, tasks] = await Promise.all([
    count(db.from("photos").select("id", head).eq("status", "pending")),
    count(db.from("profiles").select("id", head).eq("approved", false).neq("role", "admin")),
    count(db.from("admin_messages").select("id", head).eq("from_admin", false).is("read_by_admin_at", null)),
    count(db.from("photo_claims").select("id", head).eq("resolved", false)),
    count(db.from("photo_comments").select("id", head).eq("status", "pending")),
    count(db.from("videos").select("id", head).eq("status", "pending")),
    count(db.from("reports").select("id", head).eq("resolved", false)),
    count(db.from("ideas").select("id", head).eq("status", "new")),
    count(db.from("vehicle_descriptions").select("vehicle_id", head).not("pending", "is", null)),
    count(db.from("owner_elections").select("id", head).eq("status", "admin")),
    getPhotoMap().then((m) => m.unplaced.length).catch(() => 0),
    count(db.from("vehicle_events").select("id", head).eq("status", "pending")),
    count(db.from("vehicle_reports").select("id", head).eq("status", "open")),
    userId ? count(db.from("admin_tasks").select("id", head).eq("assignee_id", userId).neq("status", "done")) : Promise.resolve(0),
  ]);
  const q = `/${lang}/admin/queue`;
  const items: Item[] = [
    { icon: "🗂", label: bg ? "Мои задачи" : "My tasks", n: tasks, href: `/${lang}/admin/tasks` },
    { icon: "📥", label: bg ? "Снимки за одобрение" : "Photos to review", n: photos, href: q },
    { icon: "👤", label: bg ? "Профили чакат одобрение" : "Profiles waiting", n: users, href: `/${lang}/admin/users` },
    { icon: "💬", label: bg ? "Непрочетени съобщения" : "Unread messages", n: messages, href: `/${lang}/admin/messages` },
    { icon: "⚖️", label: bg ? "Спорове за авторство" : "Authorship disputes", n: claims, href: q },
    { icon: "🗨️", label: bg ? "Коментари за одобрение" : "Comments to review", n: comments, href: q },
    { icon: "🎥", label: bg ? "Видеа за одобрение" : "Videos to review", n: videos, href: q },
    { icon: "🚩", label: bg ? "Сигнали" : "Reports", n: reports, href: q },
    { icon: "📝", label: bg ? "Описания на коли" : "Vehicle descriptions", n: descriptions, href: q },
    { icon: "🗳", label: bg ? "Гласувания за решаване" : "Votes to decide", n: elections, href: q },
    { icon: "⚠️", label: bg ? "Сигнали за грешни данни" : "Wrong data reports", n: vreports, href: `/${lang}/admin/vehicle-reports` },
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
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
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
