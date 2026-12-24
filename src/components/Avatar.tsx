"use client";

import { frameClass } from "@/lib/shop";
import { useEquip } from "./Cosmetics";

/** frame: 1/2/3 = златна, сребърна, бронзова рамка (топ спотъри на миналия месец) */
export function Avatar({ url, name, size = "size-20", frame, uid, shopFrame }: { url?: string | null; name?: string | null; size?: string; frame?: 1 | 2 | 3 | null; uid?: string | null; shopFrame?: string | null }) {
  // купена рамка от магазина (по спотъра или изрично – за прегледа)
  const equipped = useEquip(uid).frame;
  const bought = shopFrame !== undefined ? shopFrame : equipped;
  const initial = (name ?? "?").trim().charAt(0).toUpperCase() || "?";
  const ring = frame === 1 ? "ring-4 ring-amber-400 shadow-[0_0_14px_rgba(251,191,36,0.7)]" : frame === 2 ? "ring-4 ring-slate-300" : frame === 3 ? "ring-4 ring-orange-300" : "ring-2 ring-white";
  const pic = url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className={`${size} shrink-0 rounded-full object-cover ${ring}`} />
  ) : (
    <span className={`${size} grid shrink-0 place-items-center rounded-full bg-sea-100 font-display text-2xl font-bold text-sea-600 ${ring}`}>
      {initial}
    </span>
  );
  if (!bought || frame) return pic;
  return <span className={`${frameClass(bought)} inline-flex shrink-0`}>{pic}</span>;
}
