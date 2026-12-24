import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ResetForm } from "@/components/AuthForms";
import { AuthShell } from "@/components/AuthShell";
import { getDictionary, hasLocale } from "@/lib/i18n";

// Тук идва спотърът от връзката „нова парола“ (сесията е създадена от /auth/confirm).
export async function generateMetadata({ params }: PageProps<"/[lang]/reset-password">): Promise<Metadata> {
  return { title: (await params).lang === "en" ? "New password" : "Нова парола" };
}

export default async function ResetPage({ params }: PageProps<"/[lang]/reset-password">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return (
    <AuthShell title={t.auth.resetTitle}>
      <ResetForm lang={lang} t={{ auth: t.auth, errors: t.errors }} />
    </AuthShell>
  );
}
