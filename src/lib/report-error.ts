/** 🧯 Грешките при хората → таблицата site_errors (0058). Без име, профил, адрес с параметри или координати. */
export type ErrorKind = "page" | "script" | "server" | "map";

// Шум, който не е от нашия сайт: разширения, прекъснат интернет, браузъри вътре в други приложения
const NOISE =
  /^script error\.?$|ResizeObserver loop|(chrome|moz|safari-web|webkit-masked-url)-?(extension)?:\/\/|failed to fetch|load failed|networkerror|network ?connection was lost|network error|the internet connection|AbortError|aborted|Java object is gone|webkit\.messageHandlers|__gCrWeb|zaloJSV2|NotAllowedError|request is not allowed by the user agent|Transition was (skipped|aborted)|NEXT_REDIRECT|NEXT_NOT_FOUND|NEXT_HTTP_ERROR/i;
export const isNoise = (text: string) => !text.trim() || NOISE.test(text);

/** Базата маха същото още веднъж – тук е, за да не тръгне изобщо от телефона. */
export const tidy = (text: string) =>
  text
    .replace(/[^\s@<>"']+@[^\s@<>"']+/g, "[имейл]")
    .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, "[id]")
    .replace(/\?[^\s"')]*/g, "")
    .replace(/\d+\.\d{3,}/g, "[номер]")
    .replace(/\d{6,}/g, "[номер]")
    .slice(0, 300);

/** /bg/bus/4156 → /bus/[номер]: еднаквите страници се броят заедно. */
export const pagePattern = (path: string) =>
  (path.split(/[?#]/)[0].replace(/^\/(bg|en|\[lang\])(?=\/|$)/, "") || "/")
    .replace(/\/[0-9a-f]{8}-[0-9a-f-]{27}/gi, "/[id]")
    .replace(/\/\d+(?=\/|$)/g, "/[номер]")
    .slice(0, 120);

/** „iPhone · iOS 18.5 · Safari“ от низа на браузъра. */
export function deviceName(ua: string): string {
  const app = /FBAN|FBAV/.test(ua) ? "Facebook" : /Instagram/.test(ua) ? "Instagram" : /TikTok|musical_ly|Bytedance/i.test(ua) ? "TikTok" : /Viber/i.test(ua) ? "Viber" : "";
  const browser =
    app || (/SamsungBrowser\/(\d+)/.exec(ua)?.[1] && `Samsung ${/SamsungBrowser\/(\d+)/.exec(ua)![1]}`) || (/EdgA?\/(\d+)/.exec(ua)?.[1] && `Edge ${/EdgA?\/(\d+)/.exec(ua)![1]}`) || (/OPR\/(\d+)/.exec(ua)?.[1] && `Opera ${/OPR\/(\d+)/.exec(ua)![1]}`) || (/(?:Firefox|FxiOS)\/(\d+)/.exec(ua)?.[1] && `Firefox ${/(?:Firefox|FxiOS)\/(\d+)/.exec(ua)![1]}`) || (/(?:Chrome|CriOS)\/(\d+)/.exec(ua)?.[1] && `Chrome ${/(?:Chrome|CriOS)\/(\d+)/.exec(ua)![1]}`) || (/Safari\//.test(ua) || /iPhone|iPad/.test(ua) ? "Safari" : "");
  const ios = /(?:iPhone )?OS (\d+)[_.](\d+)/.exec(ua);
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "Друго";
  const ver = /iPhone|iPad/.test(ua) && ios ? `iOS ${ios[1]}.${ios[2]}` : "";
  return [os, ver, browser].filter(Boolean).join(" · ");
}

const said = new Set<string>();

/** Праща грешка от телефона на човека. Най-много 8 различни, докато страницата е отворена. */
export async function reportError(kind: Exclude<ErrorKind, "server">, error: unknown, at = "", path = window.location.pathname) {
  try {
    if (process.env.NODE_ENV !== "production") return;
    const e = error as { message?: unknown; name?: unknown; stack?: unknown; digest?: unknown } | null;
    const text = String(e?.message ?? error ?? "");
    const stack = typeof e?.stack === "string" ? e.stack : "";
    if (isNoise(`${text}`) || isNoise(at || "x") || /-extension:\/\//.test(stack) || navigator.onLine === false) return;
    const message = tidy(`${typeof e?.name === "string" && !text.startsWith(e.name) ? `${e.name}: ` : ""}${text}${e?.digest ? ` (${String(e.digest)})` : ""}`);
    const page = pagePattern(path);
    const key = `${kind}|${page}|${message}`;
    if (said.has(key) || said.size >= 8) return;
    said.add(key);
    const where = at || /(https?:\/\/[^\s)]+:\d+:\d+)/.exec(stack)?.[1] || "";
    const [{ createClient }, device] = await Promise.all([import("@/lib/supabase/client"), phone()]);
    await createClient().rpc("report_error", {
      p_kind: kind,
      p_page: page,
      p_message: message,
      p_at: where.replace(/^https?:\/\/[^/]+/, "").replace(/\?[^:]*/, "").slice(0, 160),
      p_device: device,
      p_app: window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as { standalone?: boolean }).standalone),
      p_version: process.env.NEXT_PUBLIC_VERSION ?? "",
    });
  } catch {
    // съобщаването за грешка никога не прави нова грешка
  }
}

/** Android казва модела само ако го попиташ (iPhone не казва кой модел е). */
async function phone(): Promise<string> {
  const base = deviceName(navigator.userAgent);
  const d = (navigator as { userAgentData?: { mobile: boolean; getHighEntropyValues: (k: string[]) => Promise<{ model?: string; platformVersion?: string }> } }).userAgentData;
  if (!d?.mobile) return base;
  const v = await d.getHighEntropyValues(["model", "platformVersion"]).catch(() => null);
  return (v?.model ? base.replace("Android", `${v.model} · Android ${v.platformVersion?.split(".")[0] ?? ""}`.trim()) : base).slice(0, 60);
}
