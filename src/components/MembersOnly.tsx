import Link from "next/link";
import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/auth";
import type { Perm } from "@/lib/perms";
import type { Dictionary } from "@/lib/i18n";

/**
 * Показва съдържанието само на влезли спотъри (гостите виждат само автопарка и снимките).
 * Проверката е на сървъра – съдържанието за влезли изобщо не стига до браузъра на госта.
 * Чете бисквитката → винаги в <Suspense>.
 *
 * show = "page"  – голяма покана за вход вместо цялата страница
 * show = "card"  – малка карта с покана
 * show = "none"  – нищо
 */
export async function MembersOnly({
  lang,
  t,
  next,
  show = "page",
  perm,
  cardTitle,
  cardLead,
  children,
}: {
  lang: string;
  t: Dictionary;
  next?: string;
  show?: "page" | "card" | "none";
  /** нужно разрешение от ролята (админът има всичко) */
  perm?: Perm;
  /** свой текст за картата (иначе – текстът за колата) */
  cardTitle?: string;
  cardLead?: string;
  children: ReactNode;
}) {
  const user = await getCurrentUser();
  if (user && (!perm || user.perms.includes(perm))) return children;
  if (show === "none") return null;
  if (user && user.profile.role !== "admin" && !user.profile.approved) {
    // Влязъл е, но админът още не е одобрил профила
    return show === "card" ? (
      <div className="rounded-card border border-dashed border-line bg-surface p-5 text-center text-sm text-muted">⏳ {t.members.waitLead}</div>
    ) : (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-5xl" aria-hidden="true">⏳</p>
        <h1 className="mt-4 font-display text-2xl font-extrabold">{t.members.waitTitle}</h1>
        <p className="mt-2 text-muted">{t.members.waitLead}</p>
        <Link href={`/${lang}/fleet`} className="mt-4 inline-block rounded-xl bg-sea-500 px-5 py-2.5 font-semibold text-white hover:bg-sea-600">
          {t.nav.fleet}
        </Link>
      </div>
    );
  }
  if (user) {
    // Влязъл е, но ролята му не дава достъп
    return show === "card" ? (
      <div className="rounded-card border border-dashed border-line bg-surface p-5 text-center text-sm text-muted">🔒 {t.members.noPerm}</div>
    ) : (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-5xl" aria-hidden="true">🔒</p>
        <h1 className="mt-4 font-display text-2xl font-extrabold">{t.members.noPermTitle}</h1>
        <p className="mt-2 text-muted">{t.members.noPerm}</p>
      </div>
    );
  }
  const q = next ? `?next=${encodeURIComponent(next)}` : "";
  const buttons = (
    <div className="mt-4 flex flex-wrap justify-center gap-2">
      <Link href={`/${lang}/register`} className="rounded-xl bg-sea-500 px-5 py-2.5 font-semibold text-white hover:bg-sea-600">
        {t.members.register}
      </Link>
      <Link href={`/${lang}/login${q}`} className="rounded-xl border border-line bg-surface px-5 py-2.5 font-semibold hover:border-sea-300">
        {t.nav.login}
      </Link>
    </div>
  );
  if (show === "card") {
    return (
      <div className="rounded-card border border-dashed border-sea-500/40 bg-sea-50/50 p-5 text-center">
        <p className="font-semibold">🔒 {cardTitle ?? t.members.cardTitle}</p>
        <p className="mt-1 text-sm text-muted">{cardLead ?? t.members.cardLead}</p>
        {buttons}
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <p className="text-5xl" aria-hidden="true">🔒</p>
      <h1 className="mt-4 font-display text-2xl font-extrabold">{t.members.title}</h1>
      <p className="mt-2 text-muted">{t.members.lead}</p>
      {buttons}
    </div>
  );
}
