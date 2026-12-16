// Седмицата (понеделник – неделя) по българско време – за „Снимка на седмицата“.
export function weekStart(d: Date = new Date()): string {
  const s = new Date(d.toLocaleString("en-US", { timeZone: "Europe/Sofia" }));
  const dow = (s.getDay() + 6) % 7; // пон = 0
  s.setDate(s.getDate() - dow);
  return `${s.getFullYear()}-${String(s.getMonth() + 1).padStart(2, "0")}-${String(s.getDate()).padStart(2, "0")}`;
}
/** Понеделникът на миналата седмица */
export function lastWeekStart(): string {
  return weekStart(new Date(Date.now() - 7 * 864e5));
}
/** В тази седмица ли е датата (ISO)? */
export function inWeek(iso: string, week: string): boolean {
  const day = new Date(iso).toLocaleDateString("en-CA", { timeZone: "Europe/Sofia" });
  const end = new Date(`${week}T12:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 7);
  return day >= week && day < end.toISOString().slice(0, 10);
}
