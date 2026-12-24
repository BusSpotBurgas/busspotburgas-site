"use client";

import { useSyncExternalStore } from "react";

// Кои карти вече е отворил спотърът – пази се само в телефона/компютъра му.
const EVENT = "cards-seen";
const key = (uid: string) => `cards:${uid}`;
const read = (uid: string) => {
  try {
    return localStorage.getItem(key(uid));
  } catch {
    return null;
  }
};
const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
};

/** null = още не е отварял страницата с картите на това устройство */
export function useSeenCards(uid: string): string[] | null {
  const raw = useSyncExternalStore(subscribe, () => read(uid), () => null);
  return raw === null ? null : raw.split(",").filter(Boolean);
}

export function addSeenCards(uid: string, fleets: string[]) {
  const all = new Set([...(read(uid) ?? "").split(",").filter(Boolean), ...fleets]);
  try {
    localStorage.setItem(key(uid), [...all].join(","));
  } catch {
    return; // без място/поверителен режим – просто няма да се запомни
  }
  window.dispatchEvent(new Event(EVENT));
}
