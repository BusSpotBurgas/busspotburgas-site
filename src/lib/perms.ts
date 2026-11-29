// Разрешенията, които една роля може да дава. Автопаркът и снимките са винаги отворени.
export const PERMS = ["lines", "rankings", "signs", "search", "spotters", "upload", "comment", "rate", "holders"] as const;
export type Perm = (typeof PERMS)[number];
export const isPerm = (x: string): x is Perm => (PERMS as readonly string[]).includes(x);
