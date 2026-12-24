"use client";

import { useEffect, useState, type ReactNode } from "react";

let started = false; // първото отваряне е без анимация – да се вижда веднага

/** Меко появяване на всяка следваща страница. */
export function PageIn({ children }: { children: ReactNode }) {
  const [soft] = useState(() => started);
  useEffect(() => {
    started = true;
  }, []);
  return <div className={soft ? "page-in" : undefined}>{children}</div>;
}
