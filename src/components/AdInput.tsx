"use client";

import { useId } from "react";
import { adKey, saysNoAd } from "@/lib/photo-shared";

/** Реклама при редакция на снимка: полето + отметката „Без реклама“ (както при качване). */
export function AdField({
  ad,
  noAd,
  onChange,
  ads,
  className,
  t,
}: {
  ad: string;
  noAd: boolean;
  onChange: (v: { ad: string; noAd: boolean }) => void;
  ads: string[];
  className?: string;
  t: { ad: string; noAd: string; adPlaceholder: string; errors: { adNone: string } };
}) {
  return (
    <div className="space-y-1.5">
      {noAd ? (
        <p className={`${className} text-muted`}>🚫 {t.noAd}</p>
      ) : (
        <label className="block space-y-1">
          <span className="text-xs font-medium text-muted">📢 {t.ad}</span>
          <AdInput value={ad} onChange={(v) => onChange({ ad: v, noAd: false })} ads={ads} placeholder={t.adPlaceholder} className={className} />
        </label>
      )}
      {!noAd && saysNoAd(ad) && (
        <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 px-2 py-1.5 text-xs font-semibold text-amber-900">
          👇 {t.errors.adNone}
        </p>
      )}
      <label className={`flex w-fit cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${noAd ? "border-sea-500 bg-sea-50 text-sea-700" : "border-line bg-surface"}`}>
        <input type="checkbox" checked={noAd} onChange={(e) => onChange({ ad, noAd: e.target.checked })} className="size-4 accent-sea-500" />
        🚫 {t.noAd}
      </label>
    </div>
  );
}

/**
 * Поле за реклама: падащ списък с вече писаните реклами + може да се напише нова.
 * Ако написаното съвпада с готова реклама (без значение главни/малки букви и интервали) –
 * взема точния ѝ запис, за да няма „Лидл“ и „лидл “ като две различни.
 */
export function AdInput({
  value,
  onChange,
  ads,
  className,
  placeholder,
  hint,
}: {
  value: string;
  onChange: (v: string) => void;
  ads: string[];
  className?: string;
  placeholder?: string;
  hint?: string;
}) {
  const id = useId();
  const snap = () => {
    const hit = ads.find((a) => adKey(a) === adKey(value));
    if (hit && hit !== value) onChange(hit);
  };
  return (
    <>
      <input
        className={className}
        value={value}
        maxLength={80}
        list={ads.length ? id : undefined}
        autoComplete="off"
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onBlur={snap}
      />
      {ads.length > 0 && (
        <datalist id={id}>
          {ads.map((a) => (
            <option key={a} value={a} />
          ))}
        </datalist>
      )}
      {hint && ads.length > 0 && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </>
  );
}
