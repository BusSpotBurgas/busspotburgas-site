import type { getDictionary } from "@/lib/i18n";
import type { Direction } from "@/lib/lines";

type Dict = Awaited<ReturnType<typeof getDictionary>>;

/** Една посока на линия: спирките и разписанието. `empty` се показва, ако няма запазени часове. */
export function DirectionBlock({ d, t, streets, empty }: { d: Direction; t: Dict; streets?: string; empty?: string }) {
  const days = [
    { key: "weekday" as const, title: t.lines.weekday },
    { key: "saturday" as const, title: t.lines.saturday },
    { key: "sunday" as const, title: t.lines.sunday },
  ].filter((x) => d[x.key].length);

  return (
    <section className="rounded-card border border-line bg-surface p-5 shadow-card">
      <h2 className="font-display text-lg font-bold">
        {d.stops.length > 2 && d.stops[0] === d.stops.at(-1) ? (
          `${t.lines.circular} · ${d.stops[0]}`
        ) : d.stops.length > 4 ? (
          <>
            {d.stops[0]} <span className="text-sea-600">→</span> {d.stops.at(-1)}
          </>
        ) : d.stops.length >= 2 ? (
          d.stops.map((s, i) => (
            <span key={i}>
              {i > 0 && <span className="text-sea-600"> → </span>}
              {s}
            </span>
          ))
        ) : d.headsign ? (
          `${t.lines.towards} ${d.headsign}`
        ) : (
          t.lines.departures
        )}
      </h2>
      {streets && <p className="mt-2 text-sm text-muted">{streets}</p>}

      {d.stops.length > 4 && (
      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-semibold text-sea-600">
          {t.lines.route} ({d.stops.length} {t.lines.stops})
        </summary>
        <ol className="mt-3 border-l-2 border-sea-500/40 pl-4 text-sm">
          {d.stops.map((s, i) => (
            <li key={i} className="relative py-1 before:absolute before:-left-[1.36rem] before:top-2.5 before:size-2.5 before:rounded-full before:bg-sea-600">
              {s}
            </li>
          ))}
        </ol>
      </details>
      )}

      {!days.length && empty && <p className="mt-4 rounded-xl bg-canvas px-4 py-3 text-sm text-muted">{empty}</p>}
      <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-3">
        {days.map((x) => (
          <div key={x.key}>
            <h3 className="text-sm font-bold uppercase tracking-wide text-muted">{x.title}</h3>
            <Timetable times={d[x.key]} />
          </div>
        ))}
      </div>
    </section>
  );
}

/** Часовете, групирани по час: „05 │ 30 50“. */
function Timetable({ times }: { times: string[] }) {
  const byHour = new Map<string, string[]>();
  for (const tm of times) {
    const [h, m] = tm.split(":");
    byHour.set(h, [...(byHour.get(h) ?? []), m]);
  }
  return (
    <table className="mt-2 w-full text-sm">
      <tbody>
        {[...byHour.entries()].map(([h, mins]) => (
          <tr key={h} className="border-b border-line/60 last:border-0">
            <th className="num w-10 py-1 pr-2 text-left font-extrabold">{h}</th>
            <td className="num flex flex-wrap gap-x-3 py-1 text-ink/80">
              {mins.map((m, i) => (
                <span key={i}>{m}</span>
              ))}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
