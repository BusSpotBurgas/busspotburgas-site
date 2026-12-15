// Хроника на колата – видове събития (общо за сървъра и браузъра).
export const EVENT_KINDS = ["accident", "repair", "repaint", "ad", "route", "other"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];
export const EVENT_ICON: Record<EventKind, string> = { accident: "💥", repair: "🔧", repaint: "🎨", ad: "📢", route: "🛣️", other: "📝" };
export const EVENT_LABEL: Record<"bg" | "en", Record<EventKind, string>> = {
  bg: { accident: "Катастрофа", repair: "Ремонт", repaint: "Боядисване / нов вид", ad: "Реклама", route: "Смяна на линия / гараж", other: "Друго" },
  en: { accident: "Accident", repair: "Repair", repaint: "Repaint / new look", ad: "Advert", route: "Line / depot change", other: "Other" },
};
export type VehicleEvent = { id: number; event_date: string; kind: EventKind; text: string; status: "pending" | "approved" | "rejected"; author: string | null; fleet?: string };
