"use client";

import { useEffect } from "react";

/** Отива до картата от адреса (#k123) и я огражда – и когато страницата се е заредила след прехода. */
export function HashFocus() {
  useEffect(() => {
    let marked: Element | null = null;
    const go = () => {
      marked?.removeAttribute("data-found");
      marked = location.hash ? document.getElementById(location.hash.slice(1)) : null;
      marked?.setAttribute("data-found", "");
      marked?.scrollIntoView({ block: "center" });
    };
    const id = setTimeout(go, 60);
    addEventListener("hashchange", go);
    return () => {
      clearTimeout(id);
      removeEventListener("hashchange", go);
    };
  }, []);
  return null;
}
