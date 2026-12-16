"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { pinPhotoAction, votePotwAction } from "@/lib/week-actions";

/** 📌 Закачи в профила (витрина) */
export function PinButton({ photoId, pinned: start, lang }: { photoId: string; pinned: boolean; lang: string }) {
  const bg = lang !== "en";
  const router = useRouter();
  const [pinned, setPinned] = useState(start);
  const [msg, setMsg] = useState<string>();
  const [pending, run] = useTransition();
  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          run(async () => {
            const r = await pinPhotoAction(photoId, !pinned);
            if ("error" in r) return setMsg(r.error === "full" ? (bg ? "Витрината е пълна (3). Махни някоя от профила." : "Showcase is full (3).") : bg ? "Не стана." : "Failed.");
            setPinned(!pinned);
            setMsg(undefined);
            router.refresh();
          })
        }
        className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${pinned ? "border-amber-400 bg-amber-50 text-amber-800" : "border-line bg-surface hover:border-amber-300"}`}
      >
        📌 {pinned ? (bg ? "Във витрината" : "In showcase") : bg ? "Закачи в профила" : "Pin to profile"}
      </button>
      {msg && <span className="mt-1 text-xs text-scrapped">{msg}</span>}
    </span>
  );
}

/** 🏅 Гласувай за снимка на седмицата */
export function WeekVoteButton({ photoId, voted: start, votes: startVotes, lang }: { photoId: string; voted: boolean; votes: number; lang: string }) {
  const bg = lang !== "en";
  const router = useRouter();
  const [voted, setVoted] = useState(start);
  const [votes, setVotes] = useState(startVotes);
  const [msg, setMsg] = useState<string>();
  const [pending, run] = useTransition();
  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        disabled={pending || voted}
        onClick={() =>
          run(async () => {
            const r = await votePotwAction(photoId);
            if ("error" in r) return setMsg(r.error === "not_approved" ? (bg ? "Профилът ти още не е одобрен." : "Not approved yet.") : bg ? "Не стана." : "Failed.");
            setVoted(true);
            setVotes((v) => v + 1);
            router.refresh();
          })
        }
        className={`rounded-full px-4 py-2 text-sm font-bold transition ${voted ? "bg-amber-100 text-amber-800" : "bg-gradient-to-r from-amber-400 to-orange-500 text-white hover:brightness-105"}`}
      >
        🏅 {voted ? (bg ? "Гласува за тази" : "Voted") : bg ? "Снимка на седмицата" : "Photo of the week"} · {votes}
      </button>
      {msg && <span className="mt-1 text-xs text-scrapped">{msg}</span>}
      {!voted && <span className="mt-0.5 text-[11px] text-muted">{bg ? "1 глас на седмица – може да го смениш" : "1 vote per week"}</span>}
    </span>
  );
}
