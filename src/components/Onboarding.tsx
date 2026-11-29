"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import type { OnboardingStep } from "@/lib/auth";
import type { Model } from "@/lib/fleet";
import type { Dictionary } from "@/lib/i18n";
import { consentAction, setStepAction } from "@/lib/profile-actions";
import type { HolderVehicle } from "./HolderPicker";
import { ProfileForm } from "./ProfileForm";
import { Check, FormError, Submit, fmt } from "./ui";

type T = Pick<Dictionary, "onboarding" | "errors" | "settings" | "auth"> & { social?: Dictionary["social"] };
type ErrKey = keyof Dictionary["errors"];

const TOUR_ICONS = ["📸", "🤝", "🏆", "🥇"];

export function Onboarding({
  lang,
  uid,
  t,
  step: initialStep,
  profile,
}: {
  lang: string;
  uid: string;
  t: T;
  step: OnboardingStep;
  profile: { display_name: string | null; tiktok: string | null; avatar_url: string | null; city?: string | null; bio?: string | null };
  /** вече не се ползват: титулярите се избират след одобрение от админ (в „Настройки“) */
  models?: Model[];
  vehicles?: HolderVehicle[];
  noHolder?: string[];
}) {
  const [rawStep, setStep] = useState<OnboardingStep>(initialStep);
  const [tourIdx, setTourIdx] = useState(0);
  const [pending, start] = useTransition();
  const [consentState, consent] = useActionState(consentAction, undefined);

  const step: OnboardingStep = rawStep === "consent" && consentState?.ok ? "profile" : rawStep === "holders" ? "tour" : rawStep;

  // Номер на стъпката за лентата горе: съгласие? + профил + кратка обиколка
  const total = 1 + 1 + (initialStep === "consent" ? 1 : 0);
  const offset = initialStep === "consent" ? 1 : 0;
  const n = step === "consent" ? 1 : step === "profile" ? offset + 1 : total;

  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">{fmt(t.onboarding.stepOf, { n, total })}</p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-sea-500 transition-all duration-500" style={{ width: `${(n / total) * 100}%` }} />
        </div>
      </div>

      <div className="rounded-card border border-line bg-surface p-5 shadow-card sm:p-7">
        {step === "consent" && (
          <>
            <h1 className="font-display text-2xl font-extrabold">{t.onboarding.consentTitle}</h1>
            <p className="mt-2 text-muted">{t.onboarding.consentLead}</p>
            <form action={consent} className="mt-6 space-y-4">
              <Check name="age">{t.auth.age}</Check>
              <Check name="terms">
                {t.auth.termsPre}{" "}
                <Link href={`/${lang}/rules`} target="_blank" className="text-sea-600 underline">{t.auth.rules}</Link>{" "}
                {t.auth.and}{" "}
                <Link href={`/${lang}/privacy`} target="_blank" className="text-sea-600 underline">{t.auth.privacy}</Link>
              </Check>
              <FormError message={consentState?.error ? t.errors[consentState.error as ErrKey] : undefined} />
              <Submit>{t.onboarding.next}</Submit>
            </form>
          </>
        )}

        {step === "profile" && (
          <>
            <h1 className="font-display text-2xl font-extrabold">{t.onboarding.profileTitle}</h1>
            <p className="mt-2 mb-6 text-muted">{t.onboarding.profileLead}</p>
            <ProfileForm uid={uid} t={t} initial={profile} submitLabel={t.onboarding.next} advance onSaved={() => setStep("tour")} />
          </>
        )}

        {step === "tour" && (
          <div className="text-center">
            <div className="mx-auto grid size-20 place-items-center rounded-3xl bg-sea-50 text-4xl" aria-hidden="true">
              {TOUR_ICONS[tourIdx]}
            </div>
            <h1 className="mt-5 font-display text-2xl font-extrabold">{t.onboarding.tour[tourIdx].title}</h1>
            <p className="mx-auto mt-3 max-w-sm text-muted">{t.onboarding.tour[tourIdx].text}</p>
            {tourIdx === t.onboarding.tour.length - 1 && (
              <p className="mx-auto mt-4 max-w-sm rounded-xl bg-sand p-3 text-sm">⏳ {t.onboarding.pendingApproval}</p>
            )}
            <div className="mt-6 flex justify-center gap-1.5" aria-hidden="true">
              {t.onboarding.tour.map((_, i) => (
                <span key={i} className={`h-1.5 rounded-full transition-all ${i === tourIdx ? "w-6 bg-sea-500" : "w-1.5 bg-line"}`} />
              ))}
            </div>
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                tourIdx < t.onboarding.tour.length - 1
                  ? setTourIdx(tourIdx + 1)
                  : start(() => setStepAction("done", lang))
              }
              className="mt-7 w-full rounded-xl bg-sea-500 px-5 py-3 font-semibold text-white hover:bg-sea-600 disabled:opacity-60"
            >
              {tourIdx < t.onboarding.tour.length - 1 ? t.onboarding.next : t.onboarding.finish}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
