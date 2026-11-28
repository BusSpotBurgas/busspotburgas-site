import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { MembersOnly } from "@/components/MembersOnly";
import { getDictionary, hasLocale } from "@/lib/i18n";

/** Само за регистрирани – гостите виждат покана за вход. */
export default function RankingsGate({ children, params }: LayoutProps<"/[lang]/rankings">) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-4xl animate-pulse px-4 py-10" />}>
      <Gate params={params}>{children}</Gate>
    </Suspense>
  );
}

async function Gate({ children, params }: { children: ReactNode; params: LayoutProps<"/[lang]/rankings">["params"] }) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return (
    <MembersOnly lang={lang} t={t} perm="rankings" next={`/${lang}/rankings`}>
      {children}
    </MembersOnly>
  );
}
