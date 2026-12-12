import Link from "next/link";
import type { Album } from "@/lib/collect";
import { publicPhotoUrl } from "@/lib/photo-shared";
import { fmt } from "@/lib/fmt";

/** Плочки с албуми (корица = последно добавената снимка). */
export function AlbumGrid({ albums, lang, countLabel, admin }: { albums: Album[]; lang: string; countLabel: string; admin?: (a: Album) => React.ReactNode }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {albums.map((a) => (
        <li key={a.id} className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
          <Link href={`/${lang}/album/${a.id}`} className="group block">
            <span className="block aspect-video overflow-hidden bg-sea-50">
              {a.cover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={publicPhotoUrl(a.cover, "thumb")} alt="" loading="lazy" className="size-full object-cover transition duration-500 group-hover:scale-105" />
              ) : (
                <span className="grid size-full place-items-center text-4xl opacity-40">📁</span>
              )}
            </span>
            <span className="block px-3 pt-2 font-semibold leading-tight">{a.title}</span>
            <span className="block px-3 pb-2 text-xs text-muted">{fmt(countLabel, { n: a.count })}</span>
          </Link>
          {admin && <div className="border-t border-line px-3 py-2">{admin(a)}</div>}
        </li>
      ))}
    </ul>
  );
}
