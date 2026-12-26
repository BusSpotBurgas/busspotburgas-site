import Link from "next/link";

export type Row = { day: string; user_id: string; app: boolean; map_opens: number; map_at: string | null; last_at: string; profiles: { display_name: string | null } | null };
export type Guest = { day: string; app: boolean; visits: number; maps: number };

const when = (iso: string) => new Date(iso).toLocaleString("bg-BG", { timeZone: "Europe/Sofia", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

type Person = { id: string; name: string; app: boolean; browser: boolean; maps: number; mapAt: string | null; last: string };

const Tile = ({ n, label, note }: { n: number; label: string; note: string }) => (
  <div className="rounded-card border border-line bg-surface p-4 shadow-card">
    <p className="num text-3xl font-bold">{n}</p>
    <p className="font-semibold leading-snug">{label}</p>
    <p className="mt-0.5 text-sm text-muted">{note}</p>
  </div>
);
const People = ({ lang, list, line }: { lang: string; list: Person[]; line: (p: Person) => string }) => (
  <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
    {list.map((p) => (
      <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3">
        <span className="min-w-0">
          <Link href={`/${lang}/spotter/${p.id}`} className="block truncate font-semibold hover:underline">{p.name}</Link>
          <span className="block text-sm text-muted">{line(p)}</span>
        </span>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${p.app ? "bg-sea-50 text-sea-700" : "bg-canvas text-muted"}`}>
          {p.app ? (p.browser ? "Приложение и браузър" : "Приложение") : "Браузър"}
        </span>
      </li>
    ))}
  </ul>
);

/** 📱 Кой отваря лайв картата и кой ползва приложението (само за админи). */
export function UsageView({ lang, title, today, rows, guests, failed }: { lang: string; title: string; today: string; rows: Row[]; guests: Guest[]; failed: boolean }) {
  const people = (r: Row[]) => new Set(r.map((x) => x.user_id)).size;
  const guestSum = (day: string, key: "visits" | "maps", app?: boolean) => guests.filter((g) => g.day === day && (app === undefined || g.app === app)).reduce((s, g) => s + g[key], 0);
  const week = Array.from({ length: 7 }, (_, i) => new Date(Date.parse(today) - i * 864e5).toISOString().slice(0, 10));
  const now = rows.filter((r) => r.day === today);

  const who: Person[] = [...new Set(rows.map((r) => r.user_id))].map((id) => ({ id, r: rows.filter((x) => x.user_id === id) })).map(({ id, r }) => ({
    id,
    name: r[0].profiles?.display_name ?? "—",
    app: r.some((x) => x.app),
    browser: r.some((x) => !x.app),
    maps: r.reduce((s, x) => s + x.map_opens, 0),
    mapAt: r.map((x) => x.map_at).filter((x): x is string => Boolean(x)).sort().at(-1) ?? null,
    last: r.map((x) => x.last_at).sort().at(-1)!,
  }));
  const map = who.filter((p) => p.maps > 0).sort((a, b) => b.mapAt!.localeCompare(a.mapAt!));
  const others = who.filter((p) => !p.maps).sort((a, b) => b.last.localeCompare(a.last));

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-sea-600 hover:underline">← {title}</Link>
      <div>
        <h1 className="font-display text-3xl font-extrabold">📱 Карта и приложение</h1>
        <p className="mt-2 text-muted">Кой отваря лайв картата и кой ползва сайта като приложение, за последните 30 дни. Влезлите са с имена, а гостите са само бройка.</p>
      </div>
      {failed && <p className="rounded-card border border-line bg-surface p-5 text-sm">Данните не се заредиха. Презареди страницата.</p>}
      {!failed && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Tile n={people(now.filter((r) => r.map_opens > 0)) + guestSum(today, "maps")} label="отвориха картата днес" note={`${people(now.filter((r) => r.map_opens > 0))} влезли, ${guestSum(today, "maps")} гости`} />
            <Tile n={people(now.filter((r) => r.app)) + guestSum(today, "visits", true)} label="през приложението днес" note={`от общо ${people(now) + guestSum(today, "visits")} в сайта`} />
          </div>

          <section className="space-y-3">
            <h2 className="font-display text-xl font-bold">По дни</h2>
            <div className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
              <table className="w-full text-left text-sm">
                <thead className="bg-canvas text-muted">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Ден</th>
                    <th className="px-2 py-2.5 text-right font-semibold">Карта</th>
                    <th className="px-2 py-2.5 text-right font-semibold">Прил.</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Браузър</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {week.map((d) => {
                    const r = rows.filter((x) => x.day === d);
                    return (
                      <tr key={d}>
                        <td className="px-4 py-2.5">{new Date(d).toLocaleDateString("bg-BG", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}</td>
                        <td className="num px-2 py-2.5 text-right font-semibold">{people(r.filter((x) => x.map_opens > 0)) + guestSum(d, "maps")}</td>
                        <td className="num px-2 py-2.5 text-right">{people(r.filter((x) => x.app)) + guestSum(d, "visits", true)}</td>
                        <td className="num px-4 py-2.5 text-right">{people(r.filter((x) => !x.app)) + guestSum(d, "visits", false)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-xl font-bold">Отваряли са картата ({map.length})</h2>
            {map.length ? <People lang={lang} list={map} line={(p) => `${p.maps === 1 ? "1 път" : `${p.maps} пъти`}, последно ${when(p.mapAt!)}`} /> : <p className="rounded-card border border-line bg-surface p-5 text-center text-muted">Още никой влязъл не е отварял картата.</p>}
          </section>

          {others.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-xl font-bold">Само в сайта ({others.length})</h2>
              <People lang={lang} list={others} line={(p) => `последно ${when(p.last)}`} />
            </section>
          )}
          <p className="text-sm text-muted">Един гост може да се брои повече от веднъж, ако влиза от различни телефони или браузъри. Данните се трият сами след 90 дни.</p>
        </>
      )}
    </div>
  );
}
