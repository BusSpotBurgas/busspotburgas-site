import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const LOCALES = ["bg", "en"];
const DEFAULT = "bg";

function pickLocale(req: NextRequest): string {
  const saved = req.cookies.get("lang")?.value;
  if (saved && LOCALES.includes(saved)) return saved;
  const accept = req.headers.get("accept-language") ?? "";
  // Ако браузърът предпочита английски пред български → en, иначе bg
  for (const part of accept.split(",")) {
    const code = part.trim().slice(0, 2).toLowerCase();
    if (LOCALES.includes(code)) return code;
  }
  return DEFAULT;
}

// 🔒 Затворен ли е сайтът (Админ → Съобщения за сайта)? Помни се 30 сек, за да не се пита базата при всяка страница.
let closed = { value: false, at: 0 };
async function siteClosed(url: string, key: string): Promise<boolean> {
  if (Date.now() - closed.at < 30_000) return closed.value;
  try {
    const now = encodeURIComponent(new Date().toISOString());
    const r = await fetch(`${url}/rest/v1/site_notices?select=id&kind=eq.closed&starts_at=lte.${now}&ends_at=gt.${now}&limit=1`, {
      headers: { apikey: key },
      cache: "no-store",
      signal: AbortSignal.timeout(1500),
    });
    if (r.ok) closed = { value: ((await r.json()) as unknown[]).length > 0, at: Date.now() };
    else closed.at = Date.now();
  } catch {
    closed.at = Date.now(); // базата не отговаря → остава каквото беше
  }
  return closed.value;
}
// Админът трябва да може да влезе и докато е затворено
const OPEN_WHEN_CLOSED = /^\/(bg|en)\/(login|mfa|forgot-password|reset-password)(\/|$)/;

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const has = LOCALES.some((l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`));
  if (!has) {
    req.nextUrl.pathname = `/${pickLocale(req)}${pathname === "/" ? "" : pathname}`;
    return NextResponse.redirect(req.nextUrl);
  }

  // Обновяване на сесията на влезлия спотър (само ако има бисквитка от Supabase)
  let res = NextResponse.next({ request: req });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const shut = url && key ? siteClosed(url, key) : Promise.resolve(false); // тръгва заедно с проверката на сесията
  let admin = false;
  if (url && key && req.cookies.getAll().some((c) => c.name.startsWith("sb-"))) {
    const db = createServerClient(url, key, {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => req.cookies.set(name, value));
          res = NextResponse.next({ request: req });
          list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
        },
      },
    });
    const { data } = await db.auth.getClaims();
    const uid = data?.claims.sub;
    if (uid && (await shut)) {
      const { data: me } = await db.from("profiles").select("role").eq("id", uid).maybeSingle();
      admin = me?.role === "admin";
    }
  }
  if ((await shut) && !admin && !OPEN_WHEN_CLOSED.test(pathname)) {
    const headers = { "x-site-closed": "1", "retry-after": "3600", "cache-control": "no-store" };
    const page = req.nextUrl.clone();
    page.pathname = `/${pathname.split("/")[1]}/closed`;
    page.search = "";
    // Търсачките получават 503 („затворено за малко“), за да не запомнят този екран вместо страниците
    const bot = /googlebot|bingbot|yandex|duckduckbot|applebot/i.test(req.headers.get("user-agent") ?? "");
    const out = !bot && (req.method === "GET" || req.method === "HEAD") ? NextResponse.rewrite(page, { headers }) : new NextResponse(null, { status: 503, headers });
    res.cookies.getAll().forEach((c) => out.cookies.set(c));
    return out;
  }
  return res;
}

export const config = {
  // Пропускаме вътрешните файлове, файлове с разширение (икони, sw.js), manifest и /auth (връзки от имейл/Google)
  matcher: ["/((?!_next|api|auth/|.*\\..*|manifest.webmanifest).*)"],
};
