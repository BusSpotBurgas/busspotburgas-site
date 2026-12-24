import { inkOn } from "@/lib/ink";

/** Табелка на стара линия, с цвета ѝ от схемата на Бургасбус. */
export function OldLineBadge({ id, color, size = "md" }: { id: string; color: string; size?: "md" | "lg" }) {
  const s = size === "lg" ? "min-w-16 h-16 text-3xl rounded-2xl px-3" : "min-w-12 h-12 text-xl rounded-xl px-2";
  return (
    <span className={`num inline-grid shrink-0 place-items-center font-extrabold shadow-card ring-1 ring-inset ring-white/20 ${s}`} style={{ background: color, color: inkOn(color) }}>
      {id}
    </span>
  );
}
