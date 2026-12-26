import type { Instrumentation } from "next";
import { deviceName, isNoise, pagePattern, tidy } from "@/lib/report-error";
import { hasSupabase } from "@/lib/supabase/env";

/** 🧯 Грешките на сървъра също отиват в „Какво се чупи“. */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NODE_ENV !== "production" || process.env.NEXT_PHASE === "phase-production-build" || !hasSupabase) return;
  try {
    const e = error as { message?: string; digest?: string } | null;
    const text = String(e?.message ?? error);
    if (isNoise(text) || String(e?.digest ?? "").startsWith("NEXT_")) return;
    const { createPublicClient } = await import("@/lib/supabase/server");
    await createPublicClient().rpc("report_error", {
      p_kind: "server",
      p_page: pagePattern(context.routePath || request.path),
      p_message: tidy(`${text}${e?.digest ? ` (${e.digest})` : ""}`),
      p_at: context.routeType,
      p_device: deviceName(String(request.headers["user-agent"] ?? "")),
      p_app: false,
      p_version: process.env.NEXT_PUBLIC_VERSION ?? "",
    });
  } catch {
    // без нова грешка
  }
};
