"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { BusSilhouette } from "@/components/BusSilhouette";

/** 404 в стила на сайта: „тази спирка я няма“ + бързо търсене на кола по номер. */
export default function NotFound() {
  const { lang } = useParams<{ lang?: string }>();
  const l = lang === "en" ? "en" : "bg";
  const bg = l === "bg";
  const router = useRouter();
  const [num, setNum] = useState("");

  return (
    <div className="mx-auto max-w-xl px-4 py-14 text-center sm:py-20">
      <p className="num font-display text-7xl font-extrabold text-sea-500 sm:text-8xl">404</p>
      <div className="mx-auto mt-4 w-64 animate-drive">
        <BusSilhouette kind="18m" color="#0B6FA4" className="w-full" />
      </div>
      <h1 className="mt-6 font-display text-2xl font-extrabold sm:text-3xl">{bg ? "Тази спирка я няма 🚏" : "This stop doesn't exist 🚏"}</h1>
      <p className="mt-2 text-muted">
        {bg
          ? "Автобусът е минал по друг маршрут – страницата е преместена, изтрита или адресът е грешен."
          : "The bus took another route – the page was moved, deleted, or the address is wrong."}
      </p>

      <form
        className="mx-auto mt-6 flex max-w-xs gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (/^\d{3,6}$/.test(num)) router.push(`/${l}/bus/${num}`);
        }}
      >
        <input
          value={num}
          onChange={(e) => setNum(e.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          placeholder={bg ? "Номер на кола, напр. 3446" : "Fleet number, e.g. 3446"}
          className="num min-w-0 flex-1 rounded-xl border border-line bg-surface px-3.5 py-2.5 outline-none focus:border-sea-400"
          aria-label={bg ? "Номер на кола" : "Fleet number"}
        />
        <button type="submit" className="rounded-xl bg-sea-500 px-4 font-semibold text-white hover:bg-sea-600">
          {bg ? "Намери" : "Find"}
        </button>
      </form>

      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link href={`/${l}`} className="rounded-xl border border-line bg-surface px-4 py-2.5 font-semibold hover:border-sea-300">
          🏠 {bg ? "Начало" : "Home"}
        </Link>
        <Link href={`/${l}/fleet`} className="rounded-xl border border-line bg-surface px-4 py-2.5 font-semibold hover:border-sea-300">
          🚌 {bg ? "Автопарк" : "Fleet"}
        </Link>
        <Link href={`/${l}/map`} className="rounded-xl border border-line bg-surface px-4 py-2.5 font-semibold hover:border-sea-300">
          🗺️ {bg ? "Карта" : "Map"}
        </Link>
      </div>
    </div>
  );
}
