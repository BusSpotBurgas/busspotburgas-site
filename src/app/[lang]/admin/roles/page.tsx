import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AdminRoles, type RoleRow } from "@/components/AdminRoles";
import { requireUser } from "@/lib/auth";
import { getDictionary, hasLocale, type Locale } from "@/lib/i18n";
import { createSessionClient } from "@/lib/supabase/server";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminRolesPage({ params }: PageProps<"/[lang]/admin/roles">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-3xl animate-pulse px-4 py-8" />}>
      <Roles lang={lang} />
    </Suspense>
  );
}

// Ролята и входът с код се проверяват тук, на сървъра; базата пак проверява (RLS + is_admin()).
async function Roles({ lang }: { lang: Locale }) {
  const user = await requireUser(lang, `/${lang}/admin/roles`);
  const t = await getDictionary(lang);
  if (user.profile.role !== "admin" || user.aal !== "aal2") {
    return <p className="mx-auto max-w-3xl px-4 py-16 text-center text-muted">{t.admin.notAdmin}</p>;
  }
  const db = await createSessionClient();
  const [{ data: roles }, { data: profiles }] = await Promise.all([
    db.from("roles").select("id,name,perms,is_default").order("id"),
    db.from("profiles").select("role_id,role"),
  ]);
  const count = (id: number) => (profiles ?? []).filter((p) => p.role_id === id && p.role !== "admin").length;
  const rows: RoleRow[] = (roles ?? []).map((r) => ({ ...(r as Omit<RoleRow, "users">), users: count(r.id as number) }));
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <Link href={`/${lang}/admin`} className="text-sm font-semibold text-sea-600 hover:underline">
        ← {t.admin.title}
      </Link>
      <h1 className="font-display text-3xl font-extrabold">🎭 {t.roles.title}</h1>
      <p className="text-muted">{t.roles.lead}</p>
      <p className="text-sm font-semibold">✅ {t.roles.always}</p>
      <AdminRoles roles={rows} t={t.roles} perms={t.perms} errors={{ generic: t.errors.generic, exists: lang === "bg" ? "Вече има роля с това име." : "A role with this name already exists." }} />
    </div>
  );
}
