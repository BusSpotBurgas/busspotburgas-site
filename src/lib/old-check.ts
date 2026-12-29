import "server-only";

import { OLD_LINES, VILLAGE_LINES } from "./old-lines";
import { normLine, type LineWarning } from "./photo-map";

/** На тази дата влиза новата мрежа; по-старите снимки са по старите линии. */
export const NEW_NETWORK = "2016-11-25";
const YEAR = 365 * 864e5;

export type OldNote =
  /** линия от старата мрежа; page = има страница с маршрута ѝ */
  | { kind: "old_line"; line: string; page: string | null }
  /** линията я няма днес, но снимката е стара и тогава може да е карала */
  | { kind: "line_gone"; line: string; date: string };

/** Снимана ли е поне година преди качването? Днешното разписание не важи за нея. */
export const isOld = (day: string | null, uploaded: string) => Boolean(day) && Date.parse(uploaded) - Date.parse(day!) > YEAR;

/** Какво да пише в опашката за линията на стара снимка вместо предупреждение по днешната мрежа. */
export function oldNote(day: string, line: string, w: LineWarning | undefined): OldNote | null {
  const n = normLine(line);
  if (day < NEW_NETWORK) {
    const own = OLD_LINES.find((l) => normLine(l.id) === n);
    if (own) return { kind: "old_line", line: own.id, page: own.id };
    if (VILLAGE_LINES.some((l) => normLine(l.id) === n)) return { kind: "old_line", line: line.trim(), page: null };
  }
  return w?.kind === "no_line" ? { kind: "line_gone", line: w.line, date: day } : null;
}
