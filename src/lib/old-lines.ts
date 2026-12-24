import "server-only";

import table from "@/data/old-lines.json";
import type { Direction, LineKind } from "./lines";

/** Линия от старата мрежа (в сила до 25.11.2016 г.). Файлът се прави с „npm run lines:old“. */
export type OldLine = {
  id: string;
  kind: LineKind;
  name: string;
  note: string | null;
  color: string;
  /** "path" = маршрутът е по описание; "stops" = само спирките са приблизителни */
  approx: string | null;
  directions: (Direction & { streets: string })[];
};

export const OLD_LINES = table as OldLine[];
export const getOldLine = (id: string) => OLD_LINES.find((l) => l.id === id) ?? null;

/** Извънградските линии: само от разписанието от 2009 г., без GPS запис и без карта. */
export const VILLAGE_LINES = [
  { id: "5", name: "Бургас – Росен", rows: [["От Бургас", "5:00, 6:00, 7:00, 8:00, 9:00, 11:00, 12:00, 13:00, 14:00, 15:00, 16:00, 17:00, 19:30"]] },
  { id: "16", name: "Бургас – Черни връх – Полски извор – Тръстиково", rows: [["От Бургас", "6:40, 8:40, 11:15, 13:30, 15:30, 17:40, 19:40, 22:40"]] },
  { id: "18", name: "Бургас – Твърдица", rows: [["От Бургас", "5:20, 6:40, 8:00, 11:20, 12:40, 14:00, 15:20, 16:40, 18:30, 20:00, 22:30"]] },
  {
    id: "32",
    name: "Бургас – Банево – Изворище",
    rows: [
      ["От Бургас, делник", "6:35, 12:30, 17:40, 18:45*"],
      ["От Бургас, празник", "6:40, 17:40, 18:45*"],
      ["От Изворище, делник", "6:00, 7:35, 13:25, 18:35, 19:45*"],
      ["От Изворище, празник", "7:35, 18:35, 19:45*"],
      ["*", "само от 01.06 до 30.09"],
    ],
  },
  { id: "62", name: "Бургас – Банево – Изворище – Драганово", rows: [] as string[][] },
];
