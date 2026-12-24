import Link from "next/link";
import { getPhotoOfDay } from "@/lib/photos";
import { publicPhotoUrl } from "@/lib/photo-shared";

/** Голяма карта „Снимка на деня“ на началната страница. */
export async function PhotoOfDay({ lang, t }: { lang: string; t: { title: string; likes: string; by: string; former: string } }) {
  const d = await getPhotoOfDay();
  if (!d) return null;
  const p = d.photo;
  return (
    <section className="mx-auto max-w-6xl px-4 pt-8">
      <h2 className="font-display text-2xl font-bold tracking-tight">☀️ {t.title}</h2>
      <Link
        href={`/${lang}/photo/${p.id}`}
        className="group relative mt-4 block overflow-hidden rounded-[22px] border border-line bg-night shadow-card transition hover:shadow-lift"
      >
        <picture className="contents">
          <source media="(max-width: 640px)" srcSet={publicPhotoUrl(p.id, "thumb")} />
          { }
          <img src={publicPhotoUrl(p.id, "display")} loading="lazy" alt={`№ ${p.vehicles?.fleet_number ?? ""}`} className="aspect-video w-full object-cover transition duration-500 group-hover:scale-[1.02]" />
        </picture>
        <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-2 bg-gradient-to-t from-black/75 to-transparent p-4 text-white sm:p-6">
          <div>
            <p className="num text-3xl font-extrabold sm:text-4xl">{p.vehicles?.fleet_number}</p>
            <p className="text-sm opacity-90">
              {t.by} {p.author_name ?? t.former} · {p.line}
            </p>
          </div>
          <span className="rounded-full bg-black/45 px-3 py-1 text-sm font-semibold">♥ {d.likes} {t.likes}</span>
        </div>
      </Link>
    </section>
  );
}
