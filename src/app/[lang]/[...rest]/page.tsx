import { notFound } from "next/navigation";

// Тази страница винаги е 404 – няма какво да се проверява за „мигновено“ зареждане
export const instant = false;

/** Всеки несъществуващ адрес (/bg/нещо-грешно) → нашата страница 404 с менюто на сайта. */
export default function CatchAll() {
  notFound();
}
