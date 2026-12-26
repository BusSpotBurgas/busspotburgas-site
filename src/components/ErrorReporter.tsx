"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/report-error";

type Early = { __errs?: ErrorEvent[] | null };

/** 🧯 Слуша за грешки, които никой не е хванал, и ги праща за страницата „Какво се чупи“. */
export function ErrorReporter() {
  useEffect(() => {
    const onError = (e: ErrorEvent) => void reportError("script", e.error ?? e.message, e.filename ? `${e.filename}:${e.lineno}:${e.colno}` : "");
    const onReject = (e: PromiseRejectionEvent) => void reportError("script", e.reason);
    // грешките отпреди сайтът да е заредил се пазят от скрипта в <head>
    const w = window as Early;
    (w.__errs ?? []).forEach(onError);
    w.__errs = null;
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onReject);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onReject);
    };
  }, []);
  return null;
}
