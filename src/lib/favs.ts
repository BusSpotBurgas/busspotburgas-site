"use client";

import { useSyncExternalStore } from "react";

/** 📌 Любими в менюто: до 4 раздела, помни ги самото устройство (без база данни). Пазят се без езика: „/shop“. */
export const MAX_FAVS = 4;
const KEY = "menu-favs";
const listeners = new Set<() => void>();
let memory = "[]"; // ако браузърът не дава памет

function read() {
  try {
    return localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

function parse(raw: string): string[] {
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, MAX_FAVS) : [];
  } catch {
    return [];
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

export const favKey = (href: string) => href.replace(/^\/(bg|en)(?=\/|$)/, "");

export function useFavs() {
  const favs = parse(useSyncExternalStore(subscribe, read, () => "[]"));
  const toggle = (href: string) => {
    const k = favKey(href);
    const now = parse(read());
    if (!now.includes(k) && now.length >= MAX_FAVS) return;
    memory = JSON.stringify(now.includes(k) ? now.filter((x) => x !== k) : [...now, k]);
    try {
      localStorage.setItem(KEY, memory);
    } catch {
      // остава само до затварянето на страницата
    }
    listeners.forEach((l) => l());
  };
  return { favs, toggle };
}
