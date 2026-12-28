// ⏰ Има ли линията курс, когато е снимана колата? Само подсказка за админа: часът идва от самата снимка.

export type Trips = { weekday: string[]; saturday: string[]; sunday: string[] };
export type TripWarning = { kind: "no_trip"; line: string; time: string; near: string } | { kind: "no_day"; line: string; day: string };

/** Колата може да чака на терминала, да закъснява или да се прибира */
const SLACK = 30;
const FIXED = new Set(["01-01", "03-03", "05-01", "05-06", "05-24", "09-06", "09-22", "12-24", "12-25", "12-26"]);
const mins = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));

/** Православният Великден (юлианско смятане + 13 дни, важи за 1900–2099) */
function easter(y: number) {
  const d = (19 * (y % 19) + 15) % 30;
  const e = (2 * (y % 4) + 4 * (y % 7) - d + 34) % 7;
  const m = Math.floor((d + e + 114) / 31);
  return Date.UTC(y, m - 1, ((d + e + 114) % 31) + 1 + 13);
}
/** На празник не знаем по кое разписание карат, затова се приема всяко */
const holiday = (day: string) => {
  const off = (Date.parse(`${day}T00:00:00Z`) - easter(Number(day.slice(0, 4)))) / 864e5;
  // ако празник се падне в събота или неделя, почива се и в понеделник/вторник след него
  const prev = [1, 2].map((n) => new Date(Date.parse(`${day}T00:00:00Z`) - n * 864e5));
  const moved = [1, 2].includes(new Date(`${day}T00:00:00Z`).getUTCDay()) && prev.some((d) => [0, 6].includes(d.getUTCDay()) && FIXED.has(d.toISOString().slice(5, 10)));
  return FIXED.has(day.slice(5)) || moved || (off >= -2 && off <= 1);
};

const listFor = (day: string, d: Trips) => {
  if (holiday(day)) return [...d.weekday, ...d.saturday, ...d.sunday];
  const w = new Date(`${day}T00:00:00Z`).getUTCDay();
  return w === 0 ? d.sunday : w === 6 ? d.saturday : d.weekday;
};

export function checkTrip(line: string, dirs: Trips[], ride: number, takenAt: string): TripWarning | null {
  const at = new Date(takenAt);
  if (isNaN(+at) || !dirs.some((d) => d.weekday.length + d.saturday.length + d.sunday.length)) return null;
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Sofia" }).format(at);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Sofia", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(at);
  const t = mins(time);
  const before = new Date(Date.parse(`${day}T00:00:00Z`) - 864e5).toISOString().slice(0, 10);
  const today = dirs.flatMap((d) => listFor(day, d));
  // малко след полунощ може още да е вечерният курс от предния ден
  const trips = [...today.map((s) => ({ s, m: mins(s) })), ...dirs.flatMap((d) => listFor(before, d)).map((s) => ({ s, m: mins(s) - 1440 }))];
  let near = "";
  let gap = Infinity;
  for (const { s, m } of trips) {
    const g = t < m ? m - t : Math.max(0, t - m - ride);
    if (g < gap) [near, gap] = [s, g];
  }
  if (gap <= SLACK) return null;
  return today.length ? { kind: "no_trip", line, time, near } : { kind: "no_day", line, day };
}
