"use client";

import { useId } from "react";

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
  const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLocaleLowerCase("bg");
  const snap = () => {
    const hit = ads.find((a) => norm(a) === norm(value));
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
