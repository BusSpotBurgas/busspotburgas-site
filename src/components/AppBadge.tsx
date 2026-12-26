"use client";

import { useEffect } from "react";

type Badge = { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };

/** Числото върху иконата на приложението (iPhone: след разрешени известия). Където го няма, нищо не става. */
export function setBadge(n: number) {
  const nav = navigator as Badge;
  void (n > 0 ? nav.setAppBadge?.(n) : nav.clearAppBadge?.())?.catch(() => {});
}

export function AppBadge({ count }: { count: number }) {
  useEffect(() => setBadge(count), [count]);
  return null;
}
