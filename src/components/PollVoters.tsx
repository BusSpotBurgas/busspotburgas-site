import Link from "next/link";
import type { PollVoter } from "@/lib/polls";

/** 👥 Кой за какво и кога е гласувал */
export function PollVoters({ options, voters, lang }: { options: string[]; voters: PollVoter[]; lang: string }) {
  const when = (iso: string) => new Date(iso).toLocaleString("bg-BG", { timeZone: "Europe/Sofia", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <details className="rounded-card border border-line bg-surface p-4">
      <summary className="cursor-pointer text-sm font-bold">👥 Кой как е гласувал ({voters.length})</summary>
      <p className="mt-2 text-xs text-muted">Ако някой си смени гласа, тук се вижда последният му избор и часът на смяната.</p>
      <div className="mt-3 space-y-4">
        {options.map((o, i) => {
          const list = voters.filter((v) => v.choice === i);
          return (
            <div key={i}>
              <p className="text-sm font-semibold">
                {o} <span className="text-muted">({list.length})</span>
              </p>
              {list.length === 0 ? (
                <p className="text-sm text-muted">Още никой.</p>
              ) : (
                <ul className="mt-1 divide-y divide-line text-sm">
                  {list.map((v) => (
                    <li key={v.userId} className="flex items-center justify-between gap-3 py-1.5">
                      <Link href={`/${lang}/spotter/${v.userId}`} className="min-w-0 truncate font-semibold text-sea-600 hover:underline">
                        {v.name}
                      </Link>
                      <time dateTime={v.at} className="shrink-0 text-xs text-muted">
                        {when(v.at)}
                      </time>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </details>
  );
}
